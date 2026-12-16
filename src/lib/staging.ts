import "server-only";

import { IS_STAGING } from "./staging-environment.mjs";

export { IS_STAGING };

export const SANDBOX_SESSION_COOKIES = { customer: "__Host-a2b_sandbox_customer", admin: "__Host-a2b_sandbox_admin" } as const;
export const SANDBOX_SESSION_PATTERN = /^[0-9a-f]{64}$/;
export const SANDBOX_RESPONSE_HEADER = "X-BTL-Sandbox-Response";

export const STAGING_NO_STORE = {
  "Cache-Control": "private, no-store, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Cloudflare-CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
};

export function sandboxOrigin(): string | null {
  if (!IS_STAGING || process.env.APP_ENV !== "staging") return null;
  try {
    const url = new URL(process.env.BTL_SANDBOX_STOREFRONT_ORIGIN ?? "");
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
        ["arena2battle.com", "www.arena2battle.com", "api.arena2battle.com"].includes(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function stagingUpstream(path: string): URL {
  const url = new URL(process.env.NEXT_PUBLIC_WORDPRESS_API_URL ?? "");
  if (!IS_STAGING || url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Sandbox requires an HTTPS WordPress origin");
  }
  return new URL(path, url.origin);
}
