"use client";

import { isNewProduct } from "@/lib/productFreshness";
import { useCurrentTime } from "@/lib/useCurrentTime";

export default function ProductFreshnessBadge({ date }: { date?: string | null }) {
  const nowMs = useCurrentTime();

  if (!nowMs || !isNewProduct(date, nowMs)) return null;

  return (
    <span className="bg-brand-blue text-brand-bg text-[10px] md:text-[13px] font-bold px-3.5 py-1 uppercase tracking-wider">
      جدید
    </span>
  );
}
