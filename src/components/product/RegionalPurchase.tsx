"use client";

import { useMemo, useState, type ComponentProps } from "react";
import { Check } from "lucide-react";
import { regionLabel } from "@/lib/regions";
import PurchasePanel from "./PurchasePanel";
import { productRegions, variationRegion } from "./variationMatcher";
import { useProductMediaActions } from "./ProductMediaContext";

type Props = ComponentProps<typeof PurchasePanel> & { available: boolean };

export default function RegionalPurchase({ available, variations, region, ...props }: Props) {
  const media = useProductMediaActions();
  const [selection, setSelection] = useState(region);
  const [edition, setEdition] = useState(props.initialEdition);
  const options = useMemo(() => productRegions(variations), [variations]);
  const localCards = useMemo(
    () => variations.filter(card => variationRegion(card) === selection),
    [variations, selection],
  );

  if (!variations.some(variationRegion) && available) {
    return <PurchasePanel {...props} variations={variations} region={region} />;
  }
  if (!options.length) {
    return <p role="status" className="bg-brand-surface p-4 text-sm">در حال حاضر برای این محصول گزینه‌ای برای خرید موجود نیست.</p>;
  }

  const selected = options.includes(selection);
  return (
    <div className="flex flex-col gap-5">
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-bold text-brand-active">ریجن این محصول</legend>
        <div className="flex flex-wrap gap-2">
          {options.map(slug => (
            <button type="button" key={slug} aria-pressed={slug === selection}
              onClick={() => {
                if (selection === slug) return;
                media.showVariationImage(null, true);
                setSelection(slug);
              }}
              className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded border px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-brand-blue ${slug === selection
                ? "border-brand-blue bg-brand-blue/15 text-white"
                : "border-brand-surface_hover bg-brand-surface text-brand-surface_m hover:border-brand-blue"}`}>
              {slug === selection && <Check size={16} aria-hidden="true" />}
              {regionLabel(slug)}
            </button>
          ))}
        </div>
        <p role="status" className="mt-2 text-xs leading-6 text-brand-surface_m">
          {!selected ? `این محصول در ریجن ${regionLabel(region)} موجود نیست. ریجن اکانت خود را انتخاب کنید.`
            : selection === region ? "ریجن محصول باید با اکانت شما سازگار باشد."
            : `این خرید برای ${regionLabel(selection)} است. ریجن فروشگاه روی ${regionLabel(region)} می‌ماند.`}
        </p>
      </fieldset>
      {selected && (
        <PurchasePanel {...props} key={selection} region={selection} variations={localCards}
          initialEdition={edition} onEditionChange={setEdition} fallbackPrice={null} fallbackRegularPrice={null} />
      )}
    </div>
  );
}
