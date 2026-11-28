import AccountPageFrame, { NewTicketLink } from "@/components/account/AccountPageFrame";
import { AccountTicketsLoadingShell } from "@/components/account/AccountPageLoadingShell";

export default function Loading() {
  return (
    <AccountPageFrame
      title="تیکت‌های پشتیبانی"
      description="گفتگوهای شما با تیم پشتیبانی؛ پاسخ‌ها همین‌جا نمایش داده می‌شوند."
      action={<NewTicketLink />}
    >
      <AccountTicketsLoadingShell />
    </AccountPageFrame>
  );
}