import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthToken, getCurrentUser, getSessionId } from "@/lib/auth/session";
import { fetchGraphQL } from "@/lib/graphql";
import { GET_SESSIONS_QUERY } from "@/lib/graphql/auth";
import AvatarPicker from "@/components/account/AvatarPicker";
import ProfileEditForm from "@/components/account/ProfileEditForm";
import SetPasswordForm from "@/components/account/SetPasswordForm";
import SessionsList from "@/components/account/SessionsList";
import AccountPageFrame from "@/components/account/AccountPageFrame";
import { AccountSettingsLoadingShell } from "@/components/account/AccountPageLoadingShell";

type SessionsData = Awaited<ReturnType<typeof fetchGraphQL>>;

type SettingsUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

async function SettingsDataStream({
  user,
  currentSessionIdPromise,
  dataPromise,
}: {
  user: SettingsUser;
  currentSessionIdPromise: ReturnType<typeof getSessionId>;
  dataPromise: Promise<SessionsData>;
}) {
  const [currentSessionId, data] = await Promise.all([currentSessionIdPromise, dataPromise]);
  const sessions = data?.viewer?.sessions ?? [];
  const hasRealEmail = Boolean(user.email) && !user.email.toLowerCase().endsWith("@phone.arena2battle.local");
  return (
    <div className="flex flex-col gap-6">
      <div className="bg-brand-surface border border-brand-surface_hover p-6 flex flex-col gap-6">
        <AvatarPicker
          currentAvatarId={user.avatarId}
          currentAvatarUrl={user.avatarUrl}
          name={user.name}
          isStaff={user.isStaff}
        />
        <div className="border-t border-brand-surface_hover pt-6">
          <ProfileEditForm name={user.name} email={hasRealEmail ? user.email : ""} />
        </div>
      </div>

      <div className="bg-brand-surface border border-brand-surface_hover p-6">
        <SetPasswordForm hasManualPassword={user.hasManualPassword} />
      </div>

      <div className="flex flex-col gap-3">
        <div>
          <span className="text-sm font-bold text-white block">دستگاه‌های متصل</span>
          <span className="text-xs text-brand-m_khonsa">دستگاه‌هایی که با حساب شما وارد شده‌اند را مدیریت کنید</span>
        </div>
        <SessionsList sessions={sessions} currentSessionId={currentSessionId} />
      </div>
    </div>
  );
}

export default async function SettingsPage() {
  const token = await getAuthToken();
  const dataPromise = fetchGraphQL(GET_SESSIONS_QUERY, {}, [], "no-store", token || undefined);
  const currentSessionIdPromise = getSessionId();
  const user = await getCurrentUser();

  if (!user) redirect("/my-account");

  return (
    <AccountPageFrame title="تنظیمات حساب" description="مدیریت اطلاعات نمایشی، عکس پروفایل و دستگاه‌های متصل به حساب شما.">
      <Suspense fallback={<AccountSettingsLoadingShell />}>
        <SettingsDataStream user={user} currentSessionIdPromise={currentSessionIdPromise} dataPromise={dataPromise} />
      </Suspense>
    </AccountPageFrame>
  );
}