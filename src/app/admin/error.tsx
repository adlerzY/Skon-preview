"use client";

import { AdminButton, AdminEmpty, AdminPage } from "@/components/admin/AdminUi";

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AdminPage>
      <AdminEmpty title="دریافت اطلاعات از سرور با خطا مواجه شد." description="این به معنی حذف شدن اطلاعات نیست؛ دوباره تلاش کنید." />
      <div className="flex justify-center pb-6">
        <AdminButton variant="primary" onClick={reset}>تلاش دوباره</AdminButton>
      </div>
    </AdminPage>
  );
}