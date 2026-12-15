import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { MAX_CART_QUANTITY } from "@/lib/cartLimits";
import {
  SANDBOX_OWNER_COOKIE, SANDBOX_OWNER_PATTERN, SANDBOX_RESPONSE_HEADER,
  STAGING_NO_STORE, sandboxOrigin, stagingUpstream,
} from "@/lib/staging";

export const dynamic = "force-dynamic";
const MAX_BODY_BYTES = 4096;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function reply(data: unknown, status: number) {
  return NextResponse.json(data, { status, headers: STAGING_NO_STORE });
}

async function readBody(request: NextRequest): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return body + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function normalize(data: unknown) {
  if (!data || typeof data !== "object" || !("id" in data) || typeof data.id !== "string" ||
      !UUID_V4.test(data.id) || !("action" in data)) return null;
  const { action, id } = data;
  if (action === "status") return { action, id };
  if (action === "pay") return "success" in data && typeof data.success === "boolean"
    ? { action, id, success: data.success }
    : null;
  if (action !== "create" || !("items" in data) || !Array.isArray(data.items) ||
      !data.items.length || data.items.length > MAX_CART_QUANTITY) return null;

  let total = 0;
  const items = [];
  for (const item of data.items) {
    if (!item || typeof item !== "object") return null;
    const { productId, variationId = 0, quantity, deliveryMethod, region = "" } = item;
    if (!Number.isSafeInteger(productId) || productId < 1 ||
        !Number.isSafeInteger(variationId) || variationId < 0 ||
        !Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_CART_QUANTITY ||
        !["code", "direct", "gift"].includes(deliveryMethod) ||
        typeof region !== "string" || new TextEncoder().encode(region).length > 80) return null;
    total += quantity;
    items.push({ productId, variationId, quantity, deliveryMethod, region });
  }
  return total <= MAX_CART_QUANTITY ? { action, id, items } : null;
}

export async function POST(request: NextRequest) {
  const origin = sandboxOrigin();
  if (!origin || request.nextUrl.origin !== origin) return reply({ error: "Not found" }, 404);
  if (request.headers.get("origin") !== origin ||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return reply({ error: "Forbidden" }, 403);
  }
  const secret = process.env.BTL_STAGING_SHARED_SECRET;
  if (!secret || secret.length < 32) return reply({ error: "Unavailable" }, 503);
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return reply({ error: "Too large" }, 413);
  if (!(await checkRateLimit(`sandbox-ip:${getClientIp(request)}`, { max: 30, windowMs: 60_000 }))) {
    return reply({ error: "Sandbox rate limit" }, 429);
  }

  const owner = request.cookies.get(SANDBOX_OWNER_COOKIE)?.value;
  if (!owner || !SANDBOX_OWNER_PATTERN.test(owner)) {
    const response = reply({ code: "sandbox_session_started" }, 403);
    response.cookies.set(SANDBOX_OWNER_COOKIE, randomBytes(32).toString("hex"), {
      httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 86400,
    });
    return response;
  }

  let data: ReturnType<typeof normalize>;
  try {
    const body = await readBody(request);
    if (body === null) return reply({ error: "Too large" }, 413);
    data = normalize(JSON.parse(body));
    if (!data) return reply({ error: "Invalid request" }, 400);
  } catch {
    return reply({ error: "Invalid request" }, 400);
  }

  try {
    const nonce = randomUUID();
    const upstream = await fetch(stagingUpstream("/wp-json/btl-sandbox/v1/order"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-BTL-Staging": secret,
        "X-BTL-Sandbox-Owner": owner,
        "X-BTL-Sandbox-Request": nonce,
        "Cache-Control": "no-store",
      },
      body: JSON.stringify(data),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (!upstream.ok) {
      const status = [400, 404, 409, 422, 429].includes(upstream.status) ? upstream.status : 503;
      return reply({ error: "Sandbox request failed" }, status);
    }
    if (upstream.headers.get(SANDBOX_RESPONSE_HEADER) !== nonce) return reply({ error: "Unavailable" }, 503);
    return reply(await upstream.json(), 200);
  } catch {
    return reply({ error: "Sandbox unavailable" }, 503);
  }
}
