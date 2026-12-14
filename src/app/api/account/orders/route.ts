import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { fetchGraphQL } from "@/lib/graphql";
import { CUSTOMER_ORDERS_QUERY } from "@/lib/graphql/auth";
import { AUTH_TOKEN_COOKIE, SESSION_ID_COOKIE } from "@/lib/auth/constants";
import { keepVisibleOrder } from "@/lib/orderVisibility";
import { checkRateLimit } from "@/lib/rateLimit";
import { getJwtDatabaseId } from "@/lib/auth/jwt";

const ALL_STATUSES = ["PENDING", "PROCESSING", "ON_HOLD", "COMPLETED", "CANCELLED", "REFUNDED", "FAILED"];
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید" }, { status: 401, headers: NO_STORE });
  }

  const userKey = getJwtDatabaseId(token) ?? cookieStore.get(SESSION_ID_COOKIE)?.value;
  if (!userKey) {
    return NextResponse.json({ error: "نشست شما معتبر نیست؛ دوباره وارد شوید" }, { status: 401, headers: NO_STORE });
  }

  if (!(await checkRateLimit(`order-list:${userKey}`, { max: 120, windowMs: 60 * 1000 }))) {
    return NextResponse.json({ error: "تعداد درخواست بیش از حد مجاز است" }, { status: 429, headers: NO_STORE });
  }

  const id = request.nextUrl.searchParams.get("orderId");
  if (id !== null) {
    if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) {
      return NextResponse.json({ error: "شناسه سفارش نامعتبر است" }, { status: 400, headers: NO_STORE });
    }
    const data = await fetchGraphQL(
      `query MyOrderStatus($orderId: Int!) {
        myOrderStatus(orderId: $orderId) {
          databaseId status paymentState fulfillmentSummary retryMode payDeadline cancelledAt
          lineItems { nodes { databaseId cdkeyReady fulfillmentStatus customerMessage } }
        }
      }`,
      { orderId: Number(id) }, [], "no-store", token,
    );
    if (!data?.myOrderStatus || Number(data.myOrderStatus.databaseId) !== Number(id)) {
      return NextResponse.json({ error: "وضعیت سفارش در دسترس نیست" }, { status: 502, headers: NO_STORE });
    }
    return NextResponse.json({ order: data.myOrderStatus }, { headers: NO_STORE });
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
