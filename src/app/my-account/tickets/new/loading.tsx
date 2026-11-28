import AccountPageFrame from "@/components/account/AccountPageFrame";
import { AccountNewTicketLoadingShell } from "@/components/account/AccountPageLoadingShell";

export default function Loading() {
  return (
    <AccountPageFrame
      title="ارسال تیکت جدید"
      description="مشکل یا سؤال خود را برای تیم پشتیبانی بنویسید."
      backHref="/my-account/tickets"
      backLabel="بازگشت به تیکت‌ها"
    >
      <AccountNewTicketLoadingShell />
    </AccountPageFrame>
  );
}