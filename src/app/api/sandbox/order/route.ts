import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  const reply = (data: unknown, status: number) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  if (process.env.APP_ENV !== "staging") return reply({ error: "Not found" }, 404);
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) return reply({ error: "Forbidden" }, 403);
  const secret = process.env.BTL_STAGING_SHARED_SECRET;
  if (!secret || secret.length < 32) return reply({ error: "Unavailable" }, 503);
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).length > 4096) return reply({ error: "Too large" }, 413);
    const data = JSON.parse(body);
    if (!data || !["create", "pay", "status"].includes(data.action)) return reply({ error: "Invalid action" }, 400);
    const upstream = await fetch("https://api.arena2battle.com/wp-json/btl-sandbox/v1/order", {
      method: "POST", headers: { "Content-Type": "application/json", "X-BTL-Staging": secret },
      body: JSON.stringify(data), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000)
    });
    return reply(await upstream.json(), upstream.status);
  } catch {
    return reply({ error: "Sandbox unavailable" }, 503);
  }
}
