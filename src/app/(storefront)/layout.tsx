import type { ReactNode } from "react";
import { connection } from "next/server";
import { IS_STAGING } from "@/lib/staging";
import CommerceProviders from "@/components/providers/CommerceProviders";
import ScrollToTopButton from "@/components/ui/ScrollToTopButton";

export default async function StorefrontLayout({ children }: { children: ReactNode }) {
  if (IS_STAGING) await connection();
  return (
    <CommerceProviders isStaging={IS_STAGING}>
      <div className="flex min-h-[100dvh] flex-col pb-[calc(58px+env(safe-area-inset-bottom))] lg:pb-0">
        {children}
      </div>
      <ScrollToTopButton />
    </CommerceProviders>
  );
}