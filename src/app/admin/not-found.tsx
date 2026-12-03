import Link from "next/link";
import { AdminEmpty, AdminPage } from "@/components/admin/AdminUi";

export default function AdminNotFound() {
  return (
    <AdminPage>
      <AdminEmpty title="این مورد پیدا نشد؛ ممکن است حذف شده باشد." />
      <div className="flex justify-center gap-4 pb-6 text-[13px]">
        <Link href="/admin/orders" className="text-brand-blue hover:text-brand-active">سفارش‌ها</Link>
        <Link href="/admin" className="text-brand-m_khonsa hover:text-brand-white">پیشخوان</Link>
      </div>
    </AdminPage>
  );
}