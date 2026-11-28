import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { fetchGraphQL } from "@/lib/graphql";
import { CUSTOMER_ORDERS_QUERY } from "@/lib/graphql/auth";
import { AUTH_TOKEN_COOKIE } from "@/lib/auth/constants";
import { keepVisibleOrder } from "@/lib/orderVisibility";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

const ALL_STATUSES = ["PENDING", "PROCESSING", "ON_HOLD", "COMPLETED", "CANCELLED", "REFUNDED", "FAILED"];
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`order-list:${ip}`, { max: 120, windowMs: 60 * 1000 }))) {
    return NextResponse.json({ error: "تعداد درخواست بیش از حد مجاز است" }, { status: 429, headers: NO_STORE });
  }

  const token = (await cookies()).get(AUTH_TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید" }, { status: 401, headers: NO_STORE });
  }

  const after = request.nextUrl.searchParams.get("after") || undefined;
  const statusParam = request.nextUrl.searchParams.get("status") || "ALL";
  const statuses = ALL_STATUSES.includes(statusParam) ? [statusParam] : ALL_STATUSES;
  const search = (request.nextUrl.searchParams.get("search") || "").trim().slice(0, 20) || undefined;

  const data = await fetchGraphQL(CUSTOMER_ORDERS_QUERY, { after, statuses, search }, [], "no-store", token);

  if (!data?.myOrders) {
    return NextResponse.json({ error: "دریافت سفارش‌ها انجام نشد" }, { status: 502, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      orders: (data.myOrders.nodes ?? []).filter(keepVisibleOrder),
      pageInfo: data.myOrders.pageInfo ?? { hasNextPage: false, endCursor: null },
      downloadableItems: data.customer?.downloadableItems?.nodes ?? [],
    },
    { headers: NO_STORE }
  );
}