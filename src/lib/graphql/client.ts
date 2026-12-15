import { cookies } from "next/headers";
import { SESSION_ID_COOKIE } from "@/lib/auth/constants";
import "server-only";

import { IS_STAGING, SANDBOX_RESPONSE_HEADER, stagingUpstream } from "@/lib/staging";
const WP_GRAPHQL_URL = process.env.NEXT_PUBLIC_WORDPRESS_API_URL;
const INTERNAL_WP_GRAPHQL_URL = process.env.INTERNAL_WORDPRESS_API_URL;
const FALLBACK_LOCAL_URL = "http://tazavesh.local/graphql";
const IS_BUILD = process.env.NEXT_PHASE === "phase-production-build";
const REQUEST_TIMEOUT_MS = Number(process.env.GRAPHQL_REQUEST_TIMEOUT_MS) || (IS_BUILD ? 8_000 : 10_000);
const MAX_CONCURRENT = IS_STAGING ? 3 : Number(process.env.GRAPHQL_MAX_CONCURRENCY) || (IS_BUILD ? 3 : 8);
const QUEUE_WAIT_MS = 10_000;
const BREAKER_THRESHOLD = 5;
const BREAKER_COOLDOWN_MS = 15_000;

if (!WP_GRAPHQL_URL && process.env.NODE_ENV === "production") {
  console.error(
    "[graphql/client] NEXT_PUBLIC_WORDPRESS_API_URL تنظیم نشده؛ درخواست‌های GraphQL fail خواهند شد."
  );
}

interface Waiter {
  resolve: (acquired: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface GraphQLRuntime {
  active: number;
  queue: Waiter[];
  inflight: Map<string, Promise<any>>;
  failures: number;
  openUntil: number;
}

const PRODUCTION_RUNTIME_KEY = Symbol.for("arena2battle.graphql.runtime");
const STAGING_RUNTIME_KEY = Symbol.for("arena2battle.sandbox.graphql.runtime");
const RUNTIME_KEY = IS_STAGING ? STAGING_RUNTIME_KEY : PRODUCTION_RUNTIME_KEY;
const globalRuntime = globalThis as typeof globalThis & {
  [PRODUCTION_RUNTIME_KEY]?: GraphQLRuntime;
  [STAGING_RUNTIME_KEY]?: GraphQLRuntime;
};
const runtime: GraphQLRuntime =
  globalRuntime[RUNTIME_KEY] ??
  (globalRuntime[RUNTIME_KEY] = {
    active: 0,
    queue: [],
    inflight: new Map(),
    failures: 0,
    openUntil: 0,
  });

function resolveEndpoint(): { url: string; hostHeader?: string } {
  if (IS_STAGING) return { url: stagingUpstream("/btl-sandbox-graphql").href };
  const publicUrl = WP_GRAPHQL_URL || (process.env.NODE_ENV === "production" ? "" : FALLBACK_LOCAL_URL);
  if (!publicUrl) throw new Error("NEXT_PUBLIC_WORDPRESS_API_URL is not configured in production");

  if (!INTERNAL_WP_GRAPHQL_URL) {
    return { url: publicUrl };
  }

  let hostHeader: string | undefined;

  try {
    hostHeader = new URL(publicUrl).host;
  } catch {
    hostHeader = undefined;
  }

  return { url: INTERNAL_WP_GRAPHQL_URL, hostHeader };
}

export const parsePrice = (priceString?: string | null): number | null => {
  if (priceString === null || priceString === undefined) return null;

  const raw = String(priceString).trim();

  if (raw === "" || raw.toLowerCase() === "disabled") return null;

  const lowerBound = raw.split(/\s*(?:-|–|—|&ndash;)\s*/u)[0];

  const englishNumbers = lowerBound
    .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d).toString());

  const numericString = englishNumbers.replace(/[,،\s]/g, "");

  if (!/^\d+(?:\.\d+)?$/.test(numericString)) return null;

  const value = Number(numericString);

  return Number.isFinite(value) && value >= 0 ? value : null;
};

type CacheStrategy =
  | { type: "no-store" }
  | { type: "force-cache" }
  | { type: "revalidate"; seconds: number };

interface ExecuteArgs {
  query: string;
  variables: Record<string, unknown>;
  tags: string[];
  strategy: CacheStrategy;
  authToken?: string;
  sessionId?: string;
  bootstrapProof?: string;
  previousAuthToken?: string;
  extraHeaders: Record<string, string>;
}

interface ExecuteResult {
  data: any;
  failed: boolean;
}

function normalizeStrategy(value: CacheStrategy | RequestCache): CacheStrategy {
  if (typeof value !== "string") return value;
  return value === "no-store" ? { type: "no-store" } : { type: "force-cache" };
}

function breakerIsOpen(): boolean {
  return Date.now() < runtime.openUntil;
}

function recordSuccess() {
  runtime.failures = 0;
}

function recordFailure() {
  runtime.failures += 1;
  if (runtime.failures >= BREAKER_THRESHOLD) {
    const wasOpen = breakerIsOpen();
    runtime.openUntil = Date.now() + BREAKER_COOLDOWN_MS;
    runtime.failures = BREAKER_THRESHOLD - 1;
    if (!wasOpen) {
      console.error(`[graphql] backend unreachable, pausing public requests for ${BREAKER_COOLDOWN_MS}ms`);
    }
  }
}

function acquireSlot(): Promise<boolean> {
  if (runtime.active < MAX_CONCURRENT) {
    runtime.active += 1;
    return Promise.resolve(true);
  }

  if (IS_STAGING && runtime.queue.length >= 12) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    const waiter: Waiter = {
      resolve,
      timer: setTimeout(() => {
        const index = runtime.queue.indexOf(waiter);
        if (index !== -1) runtime.queue.splice(index, 1);
        resolve(false);
      }, QUEUE_WAIT_MS),
    };
    runtime.queue.push(waiter);
  });
}

function releaseSlot() {
  const waiter = runtime.queue.shift();
  if (waiter) {
    clearTimeout(waiter.timer);
    waiter.resolve(true);
    return;
  }
  runtime.active = Math.max(0, runtime.active - 1);
}

async function execute(args: ExecuteArgs): Promise<ExecuteResult> {
  const { query, variables, tags, strategy, authToken, sessionId, bootstrapProof, previousAuthToken, extraHeaders } = args;
  let endpoint: ReturnType<typeof resolveEndpoint>;
  try {
    endpoint = resolveEndpoint();
  } catch (error) {
    if (!IS_STAGING) throw error;
    return { data: null, failed: false };
  }
  const { url: endpointUrl, hostHeader } = endpoint;
  const nonce = IS_STAGING ? crypto.randomUUID() : null;

  const stagingSecret = IS_STAGING ? process.env.BTL_STAGING_SHARED_SECRET : undefined;
  if (IS_STAGING && (!stagingSecret || stagingSecret.length < 32)) {
    console.error("[graphql] Staging shared secret is missing or too short");
    return { data: null, failed: false };
  }

  let boundSessionId = sessionId;

  const needsSessionBinding = Boolean(authToken || bootstrapProof || previousAuthToken || sessionId);

  if (needsSessionBinding && !boundSessionId) {
    try {
      const cookieStore = await cookies();
      boundSessionId = cookieStore.get(SESSION_ID_COOKIE)?.value;
    } catch {}
  }

  const fetchOptions: RequestInit & {
    next?: { tags?: string[]; revalidate?: number };
  } = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(stagingSecret && nonce
        ? { "X-BTL-Staging": stagingSecret, "X-BTL-Sandbox-Request": nonce, "Cache-Control": "no-store" }
        : {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(boundSessionId ? { "X-BTL-Session-ID": boundSessionId } : {}),
      ...(bootstrapProof ? { "X-BTL-Session-Bootstrap": bootstrapProof } : {}),
      ...(previousAuthToken ? { "X-BTL-Previous-Authorization": `Bearer ${previousAuthToken}` } : {}),
      ...(hostHeader ? { Host: hostHeader } : {}),
      ...extraHeaders,
    },
    ...(IS_STAGING ? { redirect: "error" as const } : {}),
    body: JSON.stringify({ query, variables }),
  };

  if (strategy.type === "no-store") {
    fetchOptions.cache = "no-store";
  } else if (strategy.type === "revalidate") {
    fetchOptions.next = {
      revalidate: strategy.seconds,
      tags: tags.length > 0 ? tags.map((t) => encodeURIComponent(t)) : undefined,
    };
  } else {
    fetchOptions.cache = "force-cache";

    if (tags.length > 0) {
      fetchOptions.next = {
        tags: tags.map((t) => encodeURIComponent(t)),
      };
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(endpointUrl, {
      ...fetchOptions,
      signal: controller.signal,
    });

    if (!res.ok) {
      console.error(`GraphQL HTTP Error: ${res.status} ${res.statusText}`);
      return { data: null, failed: res.status >= 500 };
    }

    if (nonce && res.headers.get(SANDBOX_RESPONSE_HEADER) !== nonce) return { data: null, failed: true };
    const json = await res.json();
    if (IS_STAGING && json.errors) return { data: null, failed: false };

    if (json.errors) {
      console.error("GraphQL Errors:", JSON.stringify(json.errors, null, 2));

      if (!json.data) {
        console.error("GraphQL query preview:", query.trim().slice(0, 160));
        return { data: null, failed: false };
      }
    }

    return { data: json.data ?? null, failed: false };
  } catch (error) {
    const isAbort = (error as Error)?.name === "AbortError";

    if (isAbort) {
      console.error(
        `GraphQL request timed out after ${REQUEST_TIMEOUT_MS}ms — query preview:`,
        query.trim().slice(0, 160)
      );
    } else {
      console.error("Fetch GraphQL Network Error:", error);
    }

    return { data: null, failed: true };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function runPublic(args: ExecuteArgs): Promise<any> {
  const acquired = await acquireSlot();

  if (!acquired) {
    console.error("GraphQL queue wait exceeded — query preview:", args.query.trim().slice(0, 160));
    return null;
  }

  try {
    if (breakerIsOpen()) return null;

    const result = await execute(args);

    if (result.failed) recordFailure();
    else recordSuccess();

    return result.data;
  } finally {
    releaseSlot();
  }
}

export async function fetchGraphQL(
  query: string,
  variables: Record<string, unknown> = {},
  tags: string[] = [],
  cacheStrategy: CacheStrategy | RequestCache = "force-cache",
  authToken?: string,
  sessionId?: string,
  bootstrapProof?: string,
  previousAuthToken?: string,
  extraHeaders: Record<string, string> = {}
): Promise<any> {
  if (IS_STAGING) {
    // Catalog documents can declare fragments before their named query.
    // WordPress validates the parsed document before running any resolver.
    const document = query.replace(/#[^\r\n]*/g, "").trim();
    if (authToken || sessionId || bootstrapProof || previousAuthToken ||
        Object.keys(extraHeaders).length ||
        !/(?:^|\n)[ \t]*query\s+[A-Za-z_][A-Za-z_0-9]*\s*(?:\(|\{)/.test(document) ||
        /\b(?:mutation|subscription)\b/i.test(document)) {
      return null;
    }
  }
  const strategy: CacheStrategy = IS_STAGING ? { type: "no-store" } : normalizeStrategy(cacheStrategy);

  const args: ExecuteArgs = {
    query,
    variables,
    tags,
    strategy,
    authToken,
    sessionId,
    bootstrapProof,
    previousAuthToken,
    extraHeaders,
  };

  const isPublic =
    !authToken &&
    !sessionId &&
    !bootstrapProof &&
    !previousAuthToken &&
    Object.keys(extraHeaders).length === 0;

  if (!isPublic) {
    const result = await execute(args);
    return result.data;
  }

  if (breakerIsOpen()) return null;

  const key = [
    strategy.type,
    strategy.type === "revalidate" ? strategy.seconds : "",
    IS_STAGING ? "" : tags.join(","),
    query,
    JSON.stringify(variables),
  ].join("\u0001");

  const pending = runtime.inflight.get(key);
  if (pending) return pending;

  const request = runPublic(args).finally(() => {
    runtime.inflight.delete(key);
  });

  runtime.inflight.set(key, request);
  return request;
}