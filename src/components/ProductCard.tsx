import { selectSeoCategory } from "@/lib/seo/category";
import Link from "next/link";
import Image from "next/image";
import { ProductNode } from "@/lib/graphql";
import ProductCardImage from "@/components/ProductCardImage";
import ProductFreshnessBadge from "@/components/ProductFreshnessBadge";

const formatToPersianDigits = (num: number) => num.toLocaleString("fa-IR");

interface ProductCardProps {
  product: ProductNode & { activeRegion?: string; defaultEdition?: string };
  activeRegion?: string;
}

export default function ProductCard({ product, activeRegion }: ProductCardProps) {
  const categoryNodes = product.productCategories?.nodes ?? [];
  const category = selectSeoCategory(categoryNodes);
  const categorySlug = category?.slug || "uncategorized";
  const categoryName = category?.name || "بدون دسته";
  const categoryLogo = category?.image?.sourceUrl || category?.categoryImage?.sourceUrl;
  const subCategories = categoryNodes.filter(node => node !== category && node.slug !== "home" && node.slug !== "uncategorized").slice(0, 3);

  const currentMinPrice = product.parsedPrice;
  const regularMinPrice = product.parsedRegularPrice != null ? Number(product.parsedRegularPrice) : null;
  const isActualSale = regularMinPrice != null && currentMinPrice != null && regularMinPrice > currentMinPrice;

  const badges: Array<{ text: string; color: string }> = [];

  if (isActualSale) badges.push({ text: "حراج", color: "bg-brand-sabz" });
  const hasCommissionDiscount = Boolean(
    product.commissionDiscountBadge ||
    product.variationCards?.some((variation) => variation.commissionDiscountBadge)
  );

  const targetRegion = product.activeRegion || activeRegion || "eu";
  const href = `/${targetRegion}/${categorySlug}/${product.slug}`;

  return (
    <Link
      href={href}
      prefetch={false}
      data-product-prefetch="true"
      className="group flex flex-col bg-brand-surface duration-200 hover:bg-brand-surface_hover overflow-hidden relative h-full min-h-[300px] md:min-h-[380px]"
    >
      {(badges.length > 0 || hasCommissionDiscount || Boolean(product.date)) && (
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-1 items-end">
          {badges.map((badge, index) => (
            <span key={index} className={`${badge.color} text-brand-bg text-[10px] md:text-[13px] font-bold px-3.5 py-1 uppercase tracking-wider`}>
              {badge.text}
            </span>
          ))}
          <ProductFreshnessBadge date={product.date} />
          {hasCommissionDiscount && (
            <span className="bg-brand-zard text-brand-bg text-[10px] md:text-[13px] font-bold px-3.5 py-1 uppercase tracking-wider">
              تخفیف ویژه فروشگاه
            </span>
          )}
        </div>
      )}

      <div className="relative w-full aspect-[16/10] rounded-none overflow-hidden bg-[#0b0c10] flex-shrink-0">
        {product.image?.sourceUrl ? (
          <ProductCardImage src={product.image.sourceUrl} alt={product.name || "تصویر محصول"} />
        ) : (
          <div className="w-full h-full rounded-none flex items-center justify-center text-white/20 text-sm">بدون تصویر</div>
        )}
        <div className="absolute inset-0 rounded-none bg-gradient-to-t from-[#23252b] via-transparent to-transparent opacity-20"></div>
      </div>

      <div className="p-4 md:p-5 flex flex-col flex-grow">
        <div className="transform transition-transform duration-200 ease-out group-hover:-translate-y-1">
          <div className="flex items-center gap-2 mb-1">
            {categoryLogo && (
              <div className="relative w-5 h-5 opacity-90">
                <Image src={categoryLogo} alt={categoryName} fill className="object-contain" sizes="20px" />
              </div>
            )}
            <span className="text-[#8e98b0] text-[12px] font-bold uppercase tracking-wide">{categoryName}</span>
          </div>

          <h3 className="text-[#f3f4f6] font-bold text-base md:text-[17px] transition-colors duration-200 group-hover:text-white line-clamp-2 mb-1">
            {product.name}
          </h3>

          <>
            {product.shortNotify && (
              <div className="text-[#ffb400] text-[13px] mb-1 line-clamp-3 overflow-hidden">
                {product.shortNotify}
              </div>
            )}
            {subCategories.length > 0 && (
              <div className="text-[#8e98b0] text-[10px] font-medium leading-relaxed mb-2 line-clamp-1">
                {subCategories.map((sc) => `[${sc.name}]`).join(" ")}
              </div>
            )}
          </>
        </div>

        <div className="mt-auto flex items-end justify-between pt-3">
          <div className="w-full flex flex-col justify-end h-[44px]">
            {currentMinPrice != null ? (
              <>
                {isActualSale && (
                  <del className="text-[#8e98b0] text-[12px] opacity-70 line-through self-end mb-0.5">
                    {formatToPersianDigits(regularMinPrice!)}
                  </del>
                )}

                <div className="flex items-center justify-between w-full">
                  <span className="text-[#8e98b0] text-[11px] font-medium">شروع قیمت:</span>
                  <span className={`font-bold text-base md:text-[17px] flex items-center gap-1.5 ${isActualSale ? "text-[#75dd04]" : "text-white"}`}>
                    {currentMinPrice === 0 ? "رایگان" : formatToPersianDigits(currentMinPrice)}
                    {currentMinPrice !== 0 && <span className={`text-[12px] font-normal ${isActualSale ? "text-white" : "text-[#8e98b0]"}`}>تومان</span>}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-start w-full">
                <span className="text-[#ff4e4e] font-bold text-sm md:text-base">ناموجود</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
