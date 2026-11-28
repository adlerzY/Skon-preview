import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import type { ReactNode } from "react";

export function NewTicketLink() {
  return (
    <Link
      href="/my-account/tickets/new"
      className="inline-flex h-10 shrink-0 items-center gap-1.5 bg-brand-blue px-4 text-sm font-bold text-white transition-colors hover:bg-[#0062d1]"
    >
      <Plus size={15} />
      تیکت جدید
    </Link>
  );
}

export function AccountBackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex h-6 w-fit items-center gap-1 text-sm text-brand-m_khonsa transition-colors hover:text-white"
    >
      <ChevronRight size={16} />
      {label}
    </Link>
  );
}

export default function AccountPageFrame({
  title,
  description,
  action,
  backHref,
  backLabel,
  children,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      {backHref && backLabel ? <AccountBackLink href={backHref} label={backLabel} /> : null}
      <div className="flex min-h-[64px] items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-xl font-black leading-8 text-white">{title}</h1>
          <p className="text-sm leading-6 text-brand-m_khonsa">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}