"use client";

import { useId, useState } from "react";
import { HelpCircle } from "lucide-react";

export default function HelpTip({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-bold text-brand-active">{label}</span>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label="توضیحات بیشتر"
          className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
            open ? "text-brand-blue" : "text-brand-surface_m hover:text-brand-blue"
          }`}
        >
          <HelpCircle size={16} />
        </button>
      </div>
      {open ? (
        <p
          id={panelId}
          className="animate-in fade-in duration-150 border border-brand-surface_hover bg-brand-menu p-3 text-[11px] leading-6 text-brand-m_khonsa"
        >
          {text}
        </p>
      ) : null}
    </div>
  );
}