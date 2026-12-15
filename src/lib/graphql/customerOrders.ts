import "server-only";
import { fetchGraphQL } from "./client";
import { CUSTOMER_ORDERS_QUERY, RETURNED_ORDER_QUERY } from "./auth";
import { keepVisibleOrder } from "@/lib/orderVisibility";

export const ORDER_STATUSES = ["PENDING", "PROCESSING", "ON_HOLD", "COMPLETED", "CANCELLED", "REFUNDED", "FAILED"];

export async function customerOrders(
  token: string,
  returnedId?: number,
  { after, status, search }: { after?: string; status?: string; search?: string } = {},
) {
  const filtered = !!status && ORDER_STATUSES.includes(status);
  const statuses = filtered ? [status] : ORDER_STATUSES;
  const data = await fetchGraphQL(CUSTOMER_ORDERS_QUERY, { after, statuses, search }, [], "no-store", token);
  if (!data?.myOrders) return null;

  const orders = (data.myOrders.nodes ?? []).filter(keepVisibleOrder);
  // A retry can pay an order older than the first page. Preserve Woo's original cursor.
  if (!after && !search && !filtered && returnedId && Number.isInteger(returnedId) &&
      returnedId > 0 && returnedId <= 2147483647 && !orders.some((row: { databaseId: number }) => row.databaseId === returnedId)) {
    const extra = await fetchGraphQL(RETURNED_ORDER_QUERY, { orderId: returnedId }, [], "no-store", token).catch(() => null);
    const order = extra?.myOrderStatus;
    if (order?.databaseId === returnedId && ORDER_STATUSES.includes(order.status) && keepVisibleOrder(order)) {
      orders.unshift(order);
    }
  }
  return {
    orders,
    pageInfo: data.myOrders.pageInfo ?? { hasNextPage: false, endCursor: null },
    downloadableItems: data.customer?.downloadableItems?.nodes ?? [],
  };
}
