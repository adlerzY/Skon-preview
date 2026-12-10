"use client";

import { useMemo } from "react";
import { countNewProductDates } from "@/lib/productFreshness";
import { useCurrentTime } from "@/lib/useCurrentTime";

interface Subcategory {
  id: string;
  name: string;
  slug: string;
  productDates?: ReadonlyArray<string | null | undefined>;
  newCount?: number;
}

interface SubcategoryMenuProps {
  subcategories: Subcategory[];
}

export default function SubcategoryMenu({ subcategories }: SubcategoryMenuProps) {
  const nowMs = useCurrentTime();

  const items = useMemo(
    () =>
      subcategories.map((subcategory) => ({
        ...subcategory,
        newCount:
          nowMs > 0
            ? countNewProductDates(subcategory.productDates ?? [], nowMs)
            : 0,
      })),
    [subcategories, nowMs],
  );

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="زیردسته‌ها"
      className="sticky top-0 lg:top-[80px] z-40 mb-1 flex w-full items-stretch gap-x-1 overflow-x-auto bg-brand-bg pt-2 lg:pt-3 scrollbar-hide md:flex-wrap md:overflow-visible"
    >
      {items.map((sub) => (
        <a
          key={sub.id}
          href={`#subcat-${sub.slug}`}
          className="relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-none border-b-[3px] border-brand-surface_hover px-3 py-3 text-base font-bold text-brand-m_khonsa transition-colors hover:border-brand-blue hover:text-white focus-visible:border-brand-blue focus-visible:text-white focus-visible:outline-none"
        >
          {sub.name}
          {sub.newCount ? (
            <span className="group/new relative inline-flex">
              <span className="inline-flex items-center rounded-none bg-brand-blue px-1.5 py-0.5 text-[10px] font-black leading-none text-brand-bg shadow-[0_0_10px_rgba(0,116,224,0.45)]">
                جدید
              </span>
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute left-1/2 top-[calc(100%+12px)] z-50 hidden w-max max-w-[220px] -translate-x-1/2 translate-y-1 rounded-none border border-t-2 border-brand-surface_hover border-t-brand-blue bg-brand-menu px-3 py-2 text-center text-[11px] font-bold leading-5 text-white opacity-0 shadow-[0_12px_28px_rgba(0,0,0,0.6)] transition-all duration-150 group-hover/new:visible group-hover/new:translate-y-0 group-hover/new:opacity-100 md:block"
              >
                {sub.newCount > 1
                  ? `${sub.newCount.toLocaleString("fa-IR")} محصول جدید در این دسته‌بندی`
                  : "محصول جدید در این دسته‌بندی"}
              </span>
            </span>
          ) : null}
        </a>
      ))}
    </nav>
  );
}
