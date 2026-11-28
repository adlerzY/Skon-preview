import AccountPageFrame from "@/components/account/AccountPageFrame";
import { AccountReviewsLoadingShell } from "@/components/account/AccountPageLoadingShell";

export default function Loading() {
  return (
    <AccountPageFrame title="دیدگاه‌های من" description="نظراتی که برای محصولات ثبت کرده‌اید و پاسخ‌های پشتیبانی.">
      <AccountReviewsLoadingShell />
    </AccountPageFrame>
  );
}