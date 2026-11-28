import AccountPageFrame from "@/components/account/AccountPageFrame";
import { AccountSettingsLoadingShell } from "@/components/account/AccountPageLoadingShell";

export default function Loading() {
  return (
    <AccountPageFrame title="تنظیمات حساب" description="مدیریت اطلاعات نمایشی، عکس پروفایل و دستگاه‌های متصل به حساب شما.">
      <AccountSettingsLoadingShell />
    </AccountPageFrame>
  );
}