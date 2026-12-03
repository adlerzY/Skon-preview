import { notFound } from "next/navigation";
import AdminOrderDetail from "@/components/admin/AdminOrderDetail";
import { getAdminBootstrap, getAdminOrderWithContext } from "@/lib/admin/server";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) notFound();

  const bootstrap = await getAdminBootstrap();
  const order = await getAdminOrderWithContext(bootstrap, orderId);
  if (!order) notFound();

  return <AdminOrderDetail id={orderId} order={order} />;
}