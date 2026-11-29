import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { getProductHero, getProductPricing } from "@/lib/graphql";
import ProductHero from "@/components/product/ProductHero";
import ProductJsonLd from "@/components/product/ProductJsonLd";
import ProductBodySection from "@/components/product/ProductBodySection";
import { ProductBodySkeleton } from "@/components/product/ProductSkeletons";
import ProductReviewsSection from "@/components/ProductReviewsSection";
import Breadcrumbs from "@/components/seo/Breadcrumbs";
import JsonLd from "@/components/seo/JsonLd";
import { breadcrumbSchema } from "@/lib/seo/jsonld";
import RelatedProducts from "@/components/product/RelatedProducts";
import { makeMetadata, SEO_REGION, stripHtml, selectSeoCategory } from "@/lib/seo/site";

export const revalidate = 120;

function normalizeSlug(value: string): string {
  let normalized = value;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (!/%[0-9a-f]{2}/i.test(normalized)) break;
    try {
      const decoded = decodeURIComponent(normalized);
      if (decoded === normalized) break;
      normalized = decoded;
    } catch {
      break;
    }
  }
  return normalized.normalize("NFC").toLowerCase();
}

interface ProductPageProps {
  params: Promise<{ region: string; categorySlug: string; productSlug: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { region, categorySlug, productSlug } = await params;
  const [product, pricing] = await Promise.all([
    getProductHero(productSlug),
    getProductPricing(productSlug, region),
  ]);

  if (!product) {
    return {
      title: "محصول پیدا نشد",
      robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
    };
  }

  const primaryCategory = selectSeoCategory(product.productCategories?.nodes);
  const canonicalCategory = primaryCategory?.slug || categorySlug;
  const price = pricing?.parsedPrice;
  const priceText = typeof price === "number" && price > 0 ? ` قیمت از ${price.toLocaleString("fa-IR")} تومان.` : "";
  const summary = stripHtml(product.shortDescription).slice(0, 100);

  return makeMetadata({
    title: `خرید ${product.name}`,
    description: `خرید ${product.name} با تحویل سریع و پشتیبانی هر روز هفته.${priceText} ${summary}`.trim(),
    path: region === SEO_REGION ? `/${SEO_REGION}/${canonicalCategory}/${product.slug}` : undefined,
    image: product.imageLarge?.sourceUrl || product.image?.sourceUrl,
    noIndex: region !== SEO_REGION,
  });
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { region, categorySlug, productSlug } = await params;

  const heroPromise = getProductHero(productSlug);
  const pricingPromise = getProductPricing(productSlug, region);

  const product = await heroPromise;
  if (!product) notFound();

  const primaryCategory = selectSeoCategory(product.productCategories?.nodes);
  if (primaryCategory?.slug && normalizeSlug(primaryCategory.slug) !== normalizeSlug(categorySlug)) {
    permanentRedirect(`/${region}/${primaryCategory.slug}/${product.slug}`);
  }

  const canonicalCategorySlug = primaryCategory?.slug || categorySlug;
  const canonicalPath = `/${region}/${canonicalCategorySlug}/${product.slug}`;
  const categoryName = primaryCategory?.name || canonicalCategorySlug;
  const isSeoRegion = region === SEO_REGION;

  return (
    <main className="mx-auto w-full max-w-[1600px] px-6 pt-2 pb-4">
      {isSeoRegion && (
        <>
          <JsonLd
            data={breadcrumbSchema([
              { name: "فروشگاه", url: `/${SEO_REGION}` },
              { name: categoryName, url: `/${SEO_REGION}/${canonicalCategorySlug}` },
              { name: product.name, url: canonicalPath },
            ])}
          />
          <Suspense fallback={null}>
            <ProductJsonLd
              product={product}
              pricingPromise={pricingPromise}
              canonicalPath={canonicalPath}
            />
          </Suspense>
        </>
      )}

      <Breadcrumbs
        className="mb-3"
        items={[
          { label: "فروشگاه", href: `/${region}` },
          { label: categoryName, href: `/${region}/${canonicalCategorySlug}` },
          { label: product.name },
        ]}
      />

      <div className="flex flex-col gap-6 w-full" dir="rtl">
        <ProductHero
          product={product}
          region={region}
          pricingPromise={pricingPromise}
        />

        <Suspense fallback={<ProductBodySkeleton />}>
          <ProductBodySection slug={productSlug} />
        </Suspense>
<Suspense fallback={null}>
  <RelatedProducts
    region={region}
    categorySlug={canonicalCategorySlug}
    categoryName={categoryName}
    excludeSlug={product.slug}
  />
</Suspense>
        <div className="cv-auto">
          <ProductReviewsSection
            productId={product.databaseId}
            averageRating={product.averageRating ?? 0}
            reviewCount={product.reviewCount}
          />
        </div>
      </div>
    </main>
  );
}
