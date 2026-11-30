import { Globe } from "lucide-react";

const REGION_NAMES: Record<string, string> = {
  eu: "اروپا",
  us: "آمریکا",
  ua: "اوکراین",
};

export default function RegionUnavailable({ region }: { region: string }) {
  const name = REGION_NAMES[region.toLowerCase()] ?? region.toUpperCase();

  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 text-center bg-brand-surface border border-brand-surface_hover p-6"
    >
      <span className="w-12 h-12 rounded-full bg-brand-zard/10 text-brand-zard flex items-center justify-center">
        <Globe size={22} />
      </span>
      <p className="text-sm font-bold text-brand-active">این محصول در ریجن {name} موجود نیست</p>
      <p className="text-xs text-brand-m_khonsa leading-6">از منوی ریجن بالای سایت، ریجن دیگری را انتخاب کنید.</p>
    </div>
  );
}