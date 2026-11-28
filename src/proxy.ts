import { NextRequest, NextResponse } from "next/server";
import { KNOWN_REGIONS, DEFAULT_REGION } from "@/lib/regions";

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

const PUBLIC_GRAPHQL_HOST = (() => {
  try {
    return new URL(WP_GRAPHQL_URL || FALLBACK_PROD_URL).host;
  } catch {
    return undefined;
  }
})();

const refreshInFlight = new Map<string, Promise<string | null>>();
const recentRefreshes = new Map<string, { previous: string; token: string; until: number }>();

function isLegacyRoute(pathname: string): boolean {
  return LEGACY_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function resolveEndpoint(): { url: string; hostHeader?: string } {
  const publicUrl = WP_GRAPHQL_URL || FALLBACK_PROD_URL;
  if (!INTERNAL_WP_GRAPHQL_URL) return { url: publicUrl };
  return { url: INTERNAL_WP_GRAPHQL_URL, hostHeader: PUBLIC_GRAPHQL_HOST };
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const decodedBinary = atob(padded);
    const bytes = Uint8Array.from(decodedBinary, (c) => c.charCodeAt(0));
    const jsonString = new TextDecoder().decode(bytes);
    return JSON.parse(jsonString);
  } catch {
    return null;
  }
}

function needsRefresh(token: string | undefined): boolean {
  if (!token) return false;
  const payload = decodeJwtPayload(token);
  const exp = payload && typeof payload.exp === "number" ? payload.exp : null;
  if (!exp) return true;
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
  const timeoutId = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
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
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function rememberRefresh(sessionId: string, previous: string, token: string) {
  const now = Date.now();
  if (recentRefreshes.size > 500) {
    for (const [key, entry] of recentRefreshes) {
      if (entry.until <= now) recentRefreshes.delete(key);
    }
  }
  recentRefreshes.set(sessionId, { previous, token, until: now + RECENT_REFRESH_TTL_MS });
}

async function refreshAuthToken(
  refreshToken: string,
  sessionId: string,
  previousAuthToken: string
): Promise<string | null> {
  const recent = recentRefreshes.get(sessionId);
  if (recent && recent.previous === previousAuthToken && recent.until > Date.now()) {
    return recent.token;
  }

  const existing = refreshInFlight.get(sessionId);
  if (existing) return existing;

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
    if (typeof newToken !== "string" || !newToken) return null;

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
    if (touchJson?.data?.touchSession?.success !== true) return null;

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

type RefreshOutcome = { token: string | null; cooldownSeconds: number };

async function applyAuthRefresh(request: NextRequest): Promise<RefreshOutcome> {
  const authToken = request.cookies.get(AUTH_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const sessionId = request.cookies.get(SESSION_ID_COOKIE)?.value;
  const cooldown = request.cookies.get(REFRESH_COOLDOWN_COOKIE)?.value;

  if (!authToken || !refreshToken || !sessionId || !needsRefresh(authToken) || cooldownActive(cooldown)) {
    return { token: null, cooldownSeconds: 0 };
  }

  const newToken = await refreshAuthToken(refreshToken, sessionId, authToken);
  if (newToken) {
    request.cookies.set(AUTH_TOKEN_COOKIE, newToken);
  }
  return {
    token: newToken,
    cooldownSeconds: newToken ? REFRESH_SUCCESS_COOLDOWN_SECONDS : 45,
  };
}

function finalizeAuthCookie(response: NextResponse, outcome: RefreshOutcome): NextResponse {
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
    response.cookies.set(REFRESH_COOLDOWN_COOKIE, String(Math.floor(Date.now() / 1000) + outcome.cooldownSeconds), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: outcome.cooldownSeconds,
    });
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

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    /\.[a-zA-Z0-9]+$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  const hasAuthToken = Boolean(request.cookies.get(AUTH_TOKEN_COOKIE)?.value);

  if (pathname === "/maintenance" || pathname.startsWith("/maintenance/")) {
    const refreshed = hasAuthToken ? await applyAuthRefresh(request) : { token: null, cooldownSeconds: 0 };
    const response = NextResponse.next({ request });
    return finalizeAuthCookie(response, refreshed);
  }

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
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

  const cookieRegion = request.cookies.get(REGION_COOKIE)?.value?.toLowerCase();
  const activeRegion =
    cookieRegion && KNOWN_REGIONS.includes(cookieRegion) ? cookieRegion : DEFAULT_REGION;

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

export const config = {
  matcher: ["/((?!_next/|.*\\..*).*)"],
};