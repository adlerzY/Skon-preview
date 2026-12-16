
import { NextRequest, NextResponse } from "next/server";
import { KNOWN_REGIONS, DEFAULT_REGION } from "@/lib/regions";
import { SITE_URL } from "@/lib/seo/site";
import { DEVICE_COOKIE } from "@/lib/security/constants";
import { IS_STAGING, STAGING_NO_STORE, sandboxOrigin } from "@/lib/staging";

const REGION_COOKIE = "store_region";
const AUTH_TOKEN_COOKIE = "a2b_auth_token";
const REFRESH_TOKEN_COOKIE = "a2b_refresh_token";
const SESSION_ID_COOKIE = "a2b_session_id";
const REFRESH_COOLDOWN_COOKIE = "a2b_refresh_cooldown";
const AUTH_TOKEN_MAX_AGE = 60 * 60 * 24 * 3;

const WP_GRAPHQL_URL = process.env.NEXT_PUBLIC_WORDPRESS_API_URL;
const INTERNAL_WP_GRAPHQL_URL = process.env.INTERNAL_WORDPRESS_API_URL;
const FALLBACK_PROD_URL = "https://api.arena2battle.com/graphql";

const REFRESH_TIMEOUT_MS = 4_000;
const REFRESH_SUCCESS_COOLDOWN_SECONDS = 90;
const RECENT_REFRESH_TTL_MS = 60_000;

const REFRESH_QUERY =
  "mutation RefreshToken($refreshToken: String!) { refreshJwtAuthToken(input: { jwtRefreshToken: $refreshToken }) { authToken } }";

const TOUCH_SESSION_QUERY =
  "mutation TouchSession($sessionId: String!) { touchSession(input: { sessionId: $sessionId }) { success } }";

const LEGACY_ROUTE_PREFIXES = ["/shop", "/product"];

const REFRESH_FREE_API_PREFIXES = [
  "/api/search",
  "/api/header",
  "/api/blog/posts",
  "/api/reviews/list",
  "/api/revalidate",
  "/api/health",
  "/api/payment",
  "/api/auth",
];

const ORIGIN_VERIFY_SECRET = process.env.ORIGIN_VERIFY_SECRET?.trim() || "";
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ORIGIN_EXEMPT_PATHS = ["/api/health", "/api/revalidate"];
const CSRF_EXEMPT_PREFIXES = ["/api/payment/", "/api/revalidate"];
const DEVICE_COOKIE_PATHS = [
  "/my-account",
  "/cart",
  "/admin-login",
  "/api/account/header-context",
];

const PUBLIC_GRAPHQL_HOST = (() => {
  try {
    return new URL(WP_GRAPHQL_URL || FALLBACK_PROD_URL).host;
  } catch {
    return undefined;
  }
})();

const refreshInFlight = new Map<string, Promise<string | null>>();
const recentRefreshes = new Map<
  string,
  { previous: string; token: string; until: number }
>();

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;

  let diff = 0;

  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return diff === 0;
}

function originGuard(request: NextRequest): NextResponse | null {
  if (process.env.NODE_ENV !== "production" || !ORIGIN_VERIFY_SECRET) {
    return null;
  }

  const { pathname } = request.nextUrl;

  if (ORIGIN_EXEMPT_PATHS.includes(pathname)) {
    return null;
  }

  const provided = request.headers.get("x-origin-verify") ?? "";

  return safeEqual(provided, ORIGIN_VERIFY_SECRET)
    ? null
    : new NextResponse("Forbidden", { status: 403 });
}

function csrfGuard(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/api/") || !UNSAFE_METHODS.has(request.method)) return null;
  if (CSRF_EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;

  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return null;

  let host = "";
  try {
    host = new URL(origin).host;
  } catch {
    return null;
  }

  let siteHost = "";
  try {
    siteHost = new URL(SITE_URL).host;
  } catch {}

  const allowed = new Set(
    [
      request.nextUrl.host,
      request.headers.get("host"),
      request.headers.get("x-forwarded-host"),
      siteHost,
      siteHost.replace(/^www\./, ""),
      siteHost ? `www.${siteHost.replace(/^www\./, "")}` : "",
    ].filter((value): value is string => Boolean(value))
  );

  return allowed.has(host) ? null : new NextResponse("Forbidden", { status: 403 });
}

function ensureDeviceCookie(
  request: NextRequest,
  response: NextResponse
): void {
  if (request.cookies.get(DEVICE_COOKIE)?.value) {
    return;
  }

  const { pathname } = request.nextUrl;

  if (
    !DEVICE_COOKIE_PATHS.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`)
    )
  ) {
    return;
  }

  response.cookies.set(DEVICE_COOKIE, crypto.randomUUID(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

function isLegacyRoute(pathname: string): boolean {
  return LEGACY_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function resolveEndpoint(): { url: string; hostHeader?: string } {
  const publicUrl = WP_GRAPHQL_URL || FALLBACK_PROD_URL;

  if (!INTERNAL_WP_GRAPHQL_URL) {
    return { url: publicUrl };
  }

  return {
    url: INTERNAL_WP_GRAPHQL_URL,
    hostHeader: PUBLIC_GRAPHQL_HOST,
  };
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");

    if (parts.length !== 3) {
      return null;
    }

    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    );

    const decodedBinary = atob(padded);
    const bytes = Uint8Array.from(decodedBinary, (c) => c.charCodeAt(0));
    const jsonString = new TextDecoder().decode(bytes);

    return JSON.parse(jsonString);
  } catch {
    return null;
  }
}

function needsRefresh(token: string | undefined): boolean {
  if (!token) {
    return false;
  }

  const payload = decodeJwtPayload(token);
  const exp =
    payload && typeof payload.exp === "number" ? payload.exp : null;

  if (!exp) {
    return true;
  }

  return Math.floor(Date.now() / 1000) >= exp - 120;
}

function cooldownActive(value: string | undefined): boolean {
  const until = Number(value || 0);

  return Number.isFinite(until) && until > Math.floor(Date.now() / 1000);
}

async function postGraphQL(
  query: string,
  variables: Record<string, unknown>,
  headers: Record<string, string>
): Promise<{ data?: any } | null> {
  const { url, hostHeader } = resolveEndpoint();

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    REFRESH_TIMEOUT_MS
  );

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(hostHeader ? { Host: hostHeader } : {}),
        ...headers,
      },
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    return await res.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function rememberRefresh(
  sessionId: string,
  previous: string,
  token: string
): void {
  const now = Date.now();

  if (recentRefreshes.size > 500) {
    for (const [key, entry] of recentRefreshes) {
      if (entry.until <= now) {
        recentRefreshes.delete(key);
      }
    }
  }

  recentRefreshes.set(sessionId, {
    previous,
    token,
    until: now + RECENT_REFRESH_TTL_MS,
  });
}

async function refreshAuthToken(
  refreshToken: string,
  sessionId: string,
  previousAuthToken: string
): Promise<string | null> {
  const recent = recentRefreshes.get(sessionId);

  if (
    recent &&
    recent.previous === previousAuthToken &&
    recent.until > Date.now()
  ) {
    return recent.token;
  }

  const existing = refreshInFlight.get(sessionId);

  if (existing) {
    return existing;
  }

  const operation = (async () => {
    const refreshJson = await postGraphQL(
      REFRESH_QUERY,
      { refreshToken },
      {
        "X-BTL-Session-ID": sessionId,
        "X-BTL-Session-Refresh": "1",
        "X-BTL-Previous-Authorization": `Bearer ${previousAuthToken}`,
      }
    );

    const newToken = refreshJson?.data?.refreshJwtAuthToken?.authToken;

    if (typeof newToken !== "string" || !newToken) {
      return null;
    }

    const touchJson = await postGraphQL(
      TOUCH_SESSION_QUERY,
      { sessionId },
      {
        Authorization: `Bearer ${newToken}`,
        "X-BTL-Session-ID": sessionId,
        "X-BTL-Session-Refresh": "1",
        "X-BTL-Previous-Authorization": `Bearer ${previousAuthToken}`,
      }
    );

    if (touchJson?.data?.touchSession?.success !== true) {
      return null;
    }

    rememberRefresh(sessionId, previousAuthToken, newToken);

    return newToken;
  })();

  refreshInFlight.set(sessionId, operation);

  try {
    return await operation;
  } finally {
    refreshInFlight.delete(sessionId);
  }
}

type RefreshOutcome = {
  token: string | null;
  cooldownSeconds: number;
};

async function applyAuthRefresh(
  request: NextRequest
): Promise<RefreshOutcome> {
  const authToken = request.cookies.get(AUTH_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const sessionId = request.cookies.get(SESSION_ID_COOKIE)?.value;
  const cooldown = request.cookies.get(REFRESH_COOLDOWN_COOKIE)?.value;

  if (
    !authToken ||
    !refreshToken ||
    !sessionId ||
    !needsRefresh(authToken) ||
    cooldownActive(cooldown)
  ) {
    return { token: null, cooldownSeconds: 0 };
  }

  const newToken = await refreshAuthToken(
    refreshToken,
    sessionId,
    authToken
  );

  if (newToken) {
    request.cookies.set(AUTH_TOKEN_COOKIE, newToken);
  }

  return {
    token: newToken,
    cooldownSeconds: newToken ? REFRESH_SUCCESS_COOLDOWN_SECONDS : 45,
  };
}

function finalizeAuthCookie(
  response: NextResponse,
  outcome: RefreshOutcome
): NextResponse {
  if (outcome.token) {
    response.cookies.set(AUTH_TOKEN_COOKIE, outcome.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_TOKEN_MAX_AGE,
    });
  }

  if (outcome.cooldownSeconds > 0) {
    response.cookies.set(
      REFRESH_COOLDOWN_COOKIE,
      String(
        Math.floor(Date.now() / 1000) + outcome.cooldownSeconds
      ),
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: outcome.cooldownSeconds,
      }
    );
  }

  return response;
}

function needsServerAuth(pathname: string): boolean {
  if (pathname.startsWith("/api")) {
    return !REFRESH_FREE_API_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }

  return (
    pathname.startsWith("/my-account") ||
    pathname.startsWith("/cart") ||
    pathname.startsWith("/admin")
  );
}

async function proxyInner(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    /\.[a-zA-Z0-9]+$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  const hasAuthToken = Boolean(
    request.cookies.get(AUTH_TOKEN_COOKIE)?.value
  );

  if (
    pathname === "/maintenance" ||
    pathname.startsWith("/maintenance/")
  ) {
    const refreshed = hasAuthToken
      ? await applyAuthRefresh(request)
      : { token: null, cooldownSeconds: 0 };

    const response = NextResponse.next({ request });

    return finalizeAuthCookie(response, refreshed);
  }

  const isAdminRoute =
    pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdminRoute && !hasAuthToken) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin-login";

    return NextResponse.redirect(url);
  }

  const refreshed =
    hasAuthToken && needsServerAuth(pathname)
      ? await applyAuthRefresh(request)
      : { token: null, cooldownSeconds: 0 };

  if (pathname.startsWith("/api")) {
    const response = NextResponse.next({ request });

    return finalizeAuthCookie(response, refreshed);
  }

  const isNonRegionRoute =
    pathname.startsWith("/my-account") ||
    pathname.startsWith("/cart") ||
    pathname.startsWith("/admin-login") ||
    pathname.startsWith("/admin") ||
    isLegacyRoute(pathname);

  if (isNonRegionRoute) {
    const response = NextResponse.next({ request });

    return finalizeAuthCookie(response, refreshed);
  }

  const cookieRegion = request.cookies
    .get(REGION_COOKIE)
    ?.value?.toLowerCase();

  const activeRegion =
    cookieRegion && KNOWN_REGIONS.includes(cookieRegion)
      ? cookieRegion
      : DEFAULT_REGION;

  if (pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = `/${activeRegion}`;

    const response = NextResponse.redirect(url);

    return finalizeAuthCookie(response, refreshed);
  }

  const segments = pathname.split("/").filter(Boolean);
  const firstSegment = segments[0]?.toLowerCase();

  if (KNOWN_REGIONS.includes(firstSegment)) {
    const response = NextResponse.next({ request });

    return finalizeAuthCookie(response, refreshed);
  }

  const url = request.nextUrl.clone();
  url.pathname = `/${activeRegion}${pathname}`;

  const response = NextResponse.redirect(url);

  return finalizeAuthCookie(response, refreshed);
}

const STAGING_HOME_PATH = "/sandbox-home";
const STAGING_READ_APIS = new Set([
  "/api/search", "/api/header/games", "/api/header/navigation", "/api/blog/posts",
  "/api/reviews/list", "/api/health",
]);

function stagingResponse(response: NextResponse): NextResponse {
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  for (const [name, value] of Object.entries(STAGING_NO_STORE)) response.headers.set(name, value);
  return response;
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const stagingHome = path === STAGING_HOME_PATH || path.startsWith(`${STAGING_HOME_PATH}/`);
  if (stagingHome && !IS_STAGING) return new NextResponse(null, { status: 404 });
  if (path === "/sandbox-admin" && !IS_STAGING) return new NextResponse(null, { status: 404 });

  if (IS_STAGING) {
    const origin = sandboxOrigin();
    const sandbox = origin !== null && request.nextUrl.origin === origin;
    if (sandbox && path === "/api/sandbox/order" && request.method === "POST") {
      return stagingResponse(NextResponse.next());
    }
    const sandboxPage = path === "/cart" || path === "/sandbox-checkout" || path === "/sandbox-admin";
    if (!["GET", "HEAD"].includes(request.method) ||
        ((path === "/api" || path.startsWith("/api/")) && !STAGING_READ_APIS.has(path)) ||
        (sandboxPage && !sandbox) ||
        (!sandboxPage && /^\/(?:[^/]+\/)?(?:cart|checkout|my-account|admin|admin-login|login|register)(?:\/|$)/i.test(path))) {
      return stagingResponse(new NextResponse("Staging is read-only", { status: 403 }));
    }
    for (const name of [AUTH_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, SESSION_ID_COOKIE, REFRESH_COOLDOWN_COOKIE]) {
      request.cookies.delete(name);
    }
    const homeRegion = path.replace(/\/$/, "").slice(1).toLowerCase();
    if (KNOWN_REGIONS.includes(homeRegion)) {
      const url = request.nextUrl.clone();
      url.pathname = `${STAGING_HOME_PATH}/${homeRegion}`;
      return stagingResponse(NextResponse.rewrite(url, { request }));
    }
    if (!sandboxPage && !stagingHome) return stagingResponse(await proxyInner(request));

    return stagingResponse(NextResponse.next({ request }));
  }

  const rejected = originGuard(request) ?? csrfGuard(request);

  if (rejected) {
    return rejected;
  }

  const response = await proxyInner(request);

  ensureDeviceCookie(request, response);

  return response;
}

export const config = {
  matcher: ["/api/:path*", "/((?!_next/|.*\\..*).*)"],
};
