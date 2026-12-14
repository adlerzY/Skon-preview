import { Check } from "lucide-react";
import { useState } from "react";

export interface StepperItem {
  id: string;
  label: string;
  value?: string;
  status: "done" | "active" | "upcoming";
  onSelect?: () => void;
}

export default function PurchaseStepper({ items }: { items: StepperItem[] }) {
  const [tip, setTip] = useState<string | null>(null);
  return (
    <nav aria-label="مراحل خرید" dir="rtl" className="relative z-10 col-start-1 row-start-1 w-6 translate-x-full justify-self-start min-[1680px]:w-11">
      <ol className="flex flex-col gap-5">
        {items.map(({ id, label, value, status, onSelect }, index) => {
          const done = status === "done";
          const active = status === "active";
          const description = value ? `${label} · ${value}` : label;
          return (
            <li key={id} className="relative">
              {index < items.length - 1 && (
                <span aria-hidden="true" className={`absolute right-1/2 top-[22px] h-16 w-0.5 translate-x-1/2 ${done ? "bg-brand-sabz" : "bg-brand-surface_hover"}`} />
              )}
              <button
                type="button"
                aria-current={active ? "step" : undefined}
                aria-label={`${description}${done ? "، انتخاب شده" : ""}`}
                aria-disabled={!onSelect}
                onPointerEnter={event => { if (event.pointerType === "mouse") setTip(id); }}
                onMouseLeave={() => setTip(null)}
                onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setTip(id); }}
                onBlur={() => setTip(null)}
                onKeyDown={event => { if (event.key === "Escape") setTip(null); }}
                onClick={() => {
                  setTip(onSelect || tip === id ? null : id);
                  onSelect?.();
                }}
                className={`relative grid h-11 w-full place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-brand-blue ${onSelect ? "cursor-pointer" : "cursor-default"}`}
              >
                <span aria-hidden="true" className={`grid size-[18px] place-items-center rounded-full border text-[11px] font-black leading-none min-[1680px]:size-6 min-[1680px]:text-xs ${active
                  ? "border-brand-blue bg-brand-blue text-white ring-2 ring-brand-blue/20 min-[1680px]:ring-4"
                  : done ? "border-brand-sabz bg-brand-sabz text-brand-bg"
                  : "border-brand-surface_hover bg-brand-bg text-brand-m_khonsa"}`}>
                  {done ? <Check size={15} strokeWidth={3} /> : (index + 1).toLocaleString("fa-IR")}
                </span>
              </button>
              {tip === id && (
                <span aria-hidden="true" className="pointer-events-none absolute right-full top-1/2 z-10 w-max max-w-[min(12rem,55vw)] -translate-y-1/2 rounded border border-brand-surface_hover bg-brand-surface px-3 py-2 text-xs leading-5 text-white shadow-lg [overflow-wrap:anywhere]">
                  {description}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
