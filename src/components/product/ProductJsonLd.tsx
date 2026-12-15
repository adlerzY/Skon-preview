import type { ProductHeroData, ProductNode, ProductPricing } from "@/lib/graphql";
import JsonLd from "@/components/seo/JsonLd";
import { breadcrumbSchema, productSchema } from "@/lib/seo/jsonld";
import { selectSeoCategory } from "@/lib/seo/site";

export default async function ProductJsonLd({
  product,
  pricingPromise,
  canonicalPath,
  region,
  categorySlug,
}: {
  product: ProductHeroData;
  pricingPromise: Promise<ProductPricing | null>;
  canonicalPath: string;
  region: string;
  categorySlug: string;
}) {
  const pricing = await pricingPromise;
  if (!pricing || pricing.seoRegion !== region) return null;

  const enriched = {
    ...product,
    parsedPrice: pricing.isAvailableInRegion ? pricing.parsedPrice : null,
    parsedRegularPrice: pricing?.parsedRegularPrice ?? null,
    isAvailableInRegion: pricing?.isAvailableInRegion,
  } as ProductNode;

  const categoryName = selectSeoCategory(product.productCategories?.nodes)?.name;

  return (
    <>
      <JsonLd data={breadcrumbSchema([
        { name: "فروشگاه", url: `/${region}` },
        { name: categoryName || categorySlug, url: `/${region}/${categorySlug}` },
        { name: product.name, url: canonicalPath },
      ])} />
      <JsonLd data={productSchema(enriched, canonicalPath, categoryName)} />
    </>
  );
}