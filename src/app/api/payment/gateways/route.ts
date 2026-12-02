import { NextRequest, NextResponse } from "next/server";
import { fetchGraphQL } from "@/lib/graphql";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

const QUERY = `query GetPaymentGateways { paymentGateways { id label isDefault } }`;

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`gateways:${ip}`, { max: 60, windowMs: 60 * 1000 }))) {
    return NextResponse.json({ error: "تعداد درخواست بیش از حد مجاز است" }, { status: 429 });
  }

  const data = await fetchGraphQL(QUERY, {}, ["payment-gateways"], { type: "revalidate", seconds: 300 });
  const gateways = Array.isArray(data?.paymentGateways) ? data.paymentGateways : [];

  return NextResponse.json(
    { gateways },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } }
  );
}