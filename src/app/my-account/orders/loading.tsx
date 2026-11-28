import AccountPageFrame from "@/components/account/AccountPageFrame";
import { AccountOrdersLoadingShell } from "@/components/account/AccountPageLoadingShell";

export default function Loading() {
  return (
    <AccountPageFrame title="سفارش‌های من" description="وضعیت پرداخت و تحویل سفارش‌هایتان را از همین‌جا دنبال کنید.">
      <AccountOrdersLoadingShell />
    </AccountPageFrame>
  );
}