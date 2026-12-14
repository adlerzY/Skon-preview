import { Check } from "lucide-react";

export interface StepperItem {
  id: string;
  label: string;
  status: "done" | "active" | "upcoming";
  clickable: boolean;
}

interface PurchaseStepperProps {
  hasRegionStep: boolean;
  items: readonly StepperItem[];
  onSelect: (id: string) => void;
}

export default function PurchaseStepper({ items, onSelect, hasRegionStep }: PurchaseStepperProps) {
  return (
    <nav aria-label="مراحل خرید" dir="rtl" className="w-full">
      <ol className="flex flex-col">
        {items.map((item, index) => {
          const active = item.status === "active";
          const done = item.status === "done";
          const next = items[index + 1];
          const label = (
            <>
              <span className={"relative flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold " + (
                active ? "border-brand-blue bg-brand-blue text-white ring-4 ring-brand-blue/15"
                  : done ? "border-brand-sabz bg-brand-sabz text-brand-bg"
                  : "border-brand-surface_hover bg-brand-bg text-brand-surface_m"
              )}>
                {done ? <><Check size={15} strokeWidth={3} aria-hidden="true" /><span className="sr-only">انجام شده</span></>
                  : (index + (hasRegionStep ? 2 : 1)).toLocaleString("fa-IR")}
              </span>
              <span className={active ? "text-sm font-bold text-white" : "text-xs font-medium text-brand-surface_m"}>
                {item.label}
              </span>
            </>
          );
          return (
            <li key={item.id} aria-current={active ? "step" : undefined} className="relative">
              {(index > 0 || hasRegionStep) && (
                <span aria-hidden="true" className={"absolute right-[11px] top-0 h-5 w-0.5 " + (done || active ? "bg-brand-sabz/60" : "bg-brand-surface_hover")} />
              )}
              {next && <span aria-hidden="true" className={"absolute bottom-0 right-[11px] top-5 w-0.5 " + (done && next.status !== "upcoming" ? "bg-brand-sabz/60" : "bg-brand-surface_hover")} />}
              {item.clickable ? (
                <button type="button" onClick={() => onSelect(item.id)}
                  className="relative flex min-h-10 w-full items-center gap-3 rounded focus-visible:outline-2 focus-visible:outline-brand-blue hover:bg-brand-surface_hover/30">
                  {label}
                </button>
              ) : (
                <div className="relative flex min-h-10 items-center gap-3">{label}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}