import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { MAX_CART_QUANTITY } from "@/lib/cartLimits";
import {
  SANDBOX_SESSION_COOKIES, SANDBOX_SESSION_PATTERN, SANDBOX_RESPONSE_HEADER,
  STAGING_NO_STORE, sandboxOrigin, stagingUpstream,
} from "@/lib/staging";

export const dynamic = "force-dynamic";
const MAX_BODY_BYTES = 4096;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function reply(data: unknown, status: number) {
  return NextResponse.json(data, { status, headers: STAGING_NO_STORE });
}

function clearSession(cookie: string) {
  const response = reply({ ok: true }, 200);
  response.cookies.set(cookie, "", { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 0 });
  return response;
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

function normalizeOrder(data: unknown) {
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

  let data: unknown;
  let role: keyof typeof SANDBOX_SESSION_COOKIES;
  let action: string;
  try {
    const body = await readBody(request);
    if (body === null) return reply({ error: "Too large" }, 413);
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || !("action" in parsed) || typeof parsed.action !== "string") {
      return reply({ error: "Invalid request" }, 400);
    }
    const requestedRole = "role" in parsed ? parsed.role : "customer";
    if (requestedRole !== "customer" && requestedRole !== "admin") return reply({ error: "Invalid role" }, 400);
    role = requestedRole;
    action = parsed.action;
    if (action === "login") {
      const { username, password, code } = parsed as Record<string, unknown>;
      if (typeof username !== "string" || !username || username.length > 100 ||
          typeof password !== "string" || !password || new TextEncoder().encode(password).length > 256 ||
          (role === "admin" && (typeof code !== "string" || !/^[0-9]{6}$/.test(code)))) {
        return reply({ error: "Invalid credentials" }, 400);
      }
      data = { action, role, username, password, ...(role === "admin" ? { code } : {}) };
    } else if (["session", "logout"].includes(action) || (role === "admin" && action === "inventory") ||
               (role === "customer" && action === "orders")) {
      data = { action, role };
    } else if (role === "admin" && action === "stock") {
      const { productId, available } = parsed as Record<string, unknown>;
      if (typeof productId !== "number" || !Number.isSafeInteger(productId) || productId < 1 ||
          typeof available !== "number" || !Number.isInteger(available) || available < 0 || available > 100000) {
        return reply({ error: "Invalid stock" }, 400);
      }
      data = { action, role, productId, available };
    } else if (role === "customer") {
      data = normalizeOrder(parsed);
      if (!data) return reply({ error: "Invalid order" }, 400);
    } else {
      return reply({ error: "Invalid action" }, 400);
    }
  } catch {
    return reply({ error: "Invalid request" }, 400);
  }

  const cookie = SANDBOX_SESSION_COOKIES[role];
  const token = request.cookies.get(cookie)?.value;
  const hasSession = Boolean(token && SANDBOX_SESSION_PATTERN.test(token));
  if (action !== "login" && !hasSession) {
    return action === "logout" ? reply({ ok: true }, 200) : reply({ error: "Sandbox sign-in required" }, 401);
  }

  try {
    const nonce = randomUUID();
    const upstream = await fetch(stagingUpstream("/wp-json/btl-sandbox/v1/order"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-BTL-Staging": secret,
        ...(hasSession && action !== "login" ? { "X-BTL-Sandbox-Session": token! } : {}),
        "X-BTL-Sandbox-Request": nonce,
        "Cache-Control": "no-store",
      },
      body: JSON.stringify(data),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    if (!upstream.ok) {
      const status = [400, 401, 403, 404, 409, 422, 429].includes(upstream.status) ? upstream.status : 503;
      if (action === "logout" && status === 401) return clearSession(cookie);
      return reply({ error: "Sandbox request failed" }, status);
    }
    if (upstream.headers.get(SANDBOX_RESPONSE_HEADER) !== nonce) return reply({ error: "Unavailable" }, 503);
    const result = await upstream.json();
    if (action === "login") {
      if (typeof result.token !== "string" || !SANDBOX_SESSION_PATTERN.test(result.token) ||
          result.maxAge !== 14400) return reply({ error: "Unavailable" }, 503);
      const response = reply({ role }, 200);
      response.cookies.set(cookie, result.token, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: result.maxAge });
      return response;
    }
    if (action === "logout") return clearSession(cookie);
    return reply(result, 200);
  } catch {
    return reply({ error: "Sandbox unavailable" }, 503);
  }
}
