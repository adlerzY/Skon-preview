import Link from "next/link";
import ProductGrid from "@/components/ProductGrid";
import { getCategoryProducts } from "@/lib/graphql";

export default async function RelatedProducts({
  region,
  categorySlug,
  categoryName,
  excludeSlug,
}: {
  region: string;
  categorySlug: string;
  categoryName: string;
  excludeSlug: string;
}) {
  const products = await getCategoryProducts(categorySlug, region);
  const related = products.filter((product) => product.slug !== excludeSlug).slice(0, 5);

  if (related.length === 0) return null;

  return (
    <section className="cv-auto w-full border-t border-brand-surface_hover pt-5">
      <ProductGrid title="محصولات مرتبط" products={related} activeRegion={region} showTitle />
      <div className="mt-2 flex justify-center">
        <Link
          href={`/${region}/${categorySlug}`}
          prefetch={false}
          className="text-sm font-bold text-brand-blue transition-colors hover:text-white"
        >
          مشاهده همه محصولات {categoryName}
        </Link>
      </div>
    </section>
  );
}