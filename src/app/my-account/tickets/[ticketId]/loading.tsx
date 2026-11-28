import { AccountBackLink } from "@/components/account/AccountPageFrame";
import { AccountTicketDetailLoadingShell } from "@/components/account/AccountPageLoadingShell";

export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <AccountBackLink href="/my-account/tickets" label="بازگشت به تیکت‌ها" />
      <AccountTicketDetailLoadingShell />
    </div>
  );
}