import "server-only";

export type TurnstileResult = "ok" | "fail" | "unavailable";

export function turnstileConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
}

export async function verifyTurnstile(token: string, ip?: string): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return "unavailable";
  if (!token || token.length > 2048) return "fail";

  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return res.status >= 500 ? "unavailable" : "fail";

    const json = (await res.json().catch(() => null)) as { success?: boolean; "error-codes"?: string[] } | null;
    if (json?.success === true) return "ok";
    if (json?.["error-codes"]?.includes("internal-error")) return "unavailable";
    return "fail";
  } catch {
    return "unavailable";
  } finally {
    clearTimeout(timer);
  }
}