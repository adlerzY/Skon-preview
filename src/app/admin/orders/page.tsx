import { redirect } from "next/navigation";
import AdminOrdersClient from "@/components/admin/AdminOrdersClient";
import { getAdminBootstrap, getAdminOrdersWithContext } from "@/lib/admin/server";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ order?: string | string[] }>;
}) {
  const { order } = await searchParams;
  const raw = Array.isArray(order) ? order[0] : order;
  const orderId = Number(raw);
  if (Number.isInteger(orderId) && orderId > 0) redirect(`/admin/orders/${orderId}`);

  const bootstrap = await getAdminBootstrap();
  const initial = await getAdminOrdersWithContext(bootstrap, { status: "processing", search: "" });
  return <AdminOrdersClient initial={initial} permissions={bootstrap.permissions} />;
}