import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthToken, getCurrentUser } from "@/lib/auth/session";
import { customerOrders } from "@/lib/graphql/customerOrders";
import OrdersPaginated from "@/components/account/OrdersPaginated";
import AccountPageFrame from "@/components/account/AccountPageFrame";
import { AccountOrdersLoadingShell } from "@/components/account/AccountPageLoadingShell";

type OrdersData = Awaited<ReturnType<typeof customerOrders>>;

async function OrdersDataStream({
  dataPromise,
  paymentResult,
  paymentOrderId,
}: {
  dataPromise: Promise<OrdersData>;
  paymentResult?: string;
  paymentOrderId?: number;
}) {
  const data = await dataPromise;
  const orders = data?.orders ?? [];
  const pageInfo = data?.pageInfo ?? { hasNextPage: false, endCursor: null };
  const downloadableItems = data?.downloadableItems ?? [];

  return (
    <OrdersPaginated
      initialOrders={orders}
      initialPageInfo={pageInfo}
      downloadableItems={downloadableItems}
      paymentResult={paymentResult}
      paymentOrderId={paymentOrderId}
    />
  );
}

export default async function OrdersView({
  paymentResult,
  paymentOrderId,
}: {
  paymentResult?: string;
  paymentOrderId?: number;
}) {
  const token = await getAuthToken();
  if (!token) redirect("/my-account");
  const dataPromise = customerOrders(token, paymentOrderId);
  const user = await getCurrentUser();

  if (!user) redirect("/my-account");

  return (
    <AccountPageFrame title="سفارش‌های من" description="وضعیت پرداخت و تحویل سفارش‌هایتان را از همین‌جا دنبال کنید.">
      <Suspense fallback={<AccountOrdersLoadingShell />}>
        <OrdersDataStream dataPromise={dataPromise} paymentResult={paymentResult} paymentOrderId={paymentOrderId} />
      </Suspense>
    </AccountPageFrame>
  );
}