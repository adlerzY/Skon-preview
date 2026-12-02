import type { Metadata } from "next";
import { Fragment, Suspense } from "react";
import { notFound } from "next/navigation";
import { getCategoryShell, getCategoryProducts } from "@/lib/graphql";
import { getCategoryHeroTabs } from "@/lib/graphql/categoryHeroTabs";
import type { ProductNode, HeroTabItem } from "@/lib/graphql";
import CategoryHero from "@/components/Hero";
import CategoryHeroTabs from "@/components/CategoryHeroTabs";
import SubcategoryMenu from "@/components/ui/SubcategoryMenu";
import DynamicProductGrid from "@/components/ProductGrid";
import Breadcrumbs from "@/components/seo/Breadcrumbs";
import JsonLd from "@/components/seo/JsonLd";
import {
  breadcrumbSchema,
  collectionPageSchema,
} from "@/lib/seo/jsonld";
import {
  makeMetadata,
  SEO_REGION,
  selectSeoCategory,
  stripHtml,
} from "@/lib/seo/site";
import { ProductGridSkeleton } from "@/components/home/HomeSkeletons";

const NEW_PRODUCT_WINDOW_MS = 15 * 24 * 60 * 60 * 1000;

interface CategoryPageProps {
  params: Promise<{ categorySlug: string; region: string }>;
}

async function CategoryProductGroups({
  region,
  category,
  productsPromise,
  heroTabs,
}: {
  region: string;
  category: any;
  productsPromise: Promise<any[]>;
  heroTabs: HeroTabItem[];
}) {
  const allProducts = await productsPromise;
  const subcategories = category.children?.nodes ?? [];

  const groupedMap = new Map<string, any[]>();

  for (const subcategory of subcategories) {
    groupedMap.set(subcategory.slug, []);
  }

  const standaloneProducts: any[] = [];

  for (const product of allProducts) {
    const productCategorySlugs = new Set(
      (product.productCategories?.nodes ?? [])
        .map((cat: any) => cat.slug)
        .filter(Boolean),
    );

    let matchedSubcategory = false;

    for (const subcategory of subcategories) {
      if (!productCategorySlugs.has(subcategory.slug)) continue;

      groupedMap.get(subcategory.slug)?.push(product);
      matchedSubcategory = true;
    }

    if (!matchedSubcategory) {
      standaloneProducts.push(product);
    }
  }

  const now = Date.now();

  const groupedProducts = subcategories
    .map((subcat: any) => {
      const products = groupedMap.get(subcat.slug) ?? [];
      const newCount = products.reduce((count: number, product: any) => {
        const time = product.date ? new Date(product.date).getTime() : 0;
        return time > 0 && now - time < NEW_PRODUCT_WINDOW_MS
          ? count + 1
          : count;
      }, 0);

      return { ...subcat, products, newCount };
    })
    .filter((group: any) => group.products.length > 0);

  const secondBanner = <CategoryHeroTabs tabs={heroTabs} />;

  return (
    <>
      {groupedProducts.length > 0 && (
        <SubcategoryMenu subcategories={groupedProducts} />
      )}

      {standaloneProducts.length > 0 && (
        <div className="mt-3">
          <DynamicProductGrid
            products={standaloneProducts}
            activeRegion={region}
          />
          {groupedProducts.length === 0 && secondBanner}
        </div>
      )}

      {groupedProducts.length > 0 && (
        <div className="mt-2">
          {groupedProducts.map((group: any, index: number) => (
            <Fragment key={group.id}>
              <div
                id={`subcat-${group.slug}`}
                className="scroll-mt-36 my-6"
              >
                <DynamicProductGrid
                  title={group.name}
                  products={group.products}
                  activeRegion={region}
                />
              </div>

              {index === 0 && secondBanner}
            </Fragment>
          ))}
        </div>
      )}

      {groupedProducts.length === 0 && standaloneProducts.length === 0 &&
        secondBanner}
    </>
  );
}

async function CategoryJsonLd({
  name,
  description,
  path,
  productsPromise,
}: {
  name: string;
  description?: string;
  path: string;
  productsPromise: Promise<ProductNode[]>;
}) {
  const products = await productsPromise;

  const items = products
    .slice(0, 30)
    .map((product) => {
      const slug = selectSeoCategory(
        product.productCategories?.nodes
      )?.slug;

      return slug
        ? {
            name: product.name,
            path: `/${SEO_REGION}/${slug}/${product.slug}`,
          }
        : null;
    })
    .filter(
      (item): item is { name: string; path: string } =>
        item !== null,
    );

  return (
    <JsonLd
      data={collectionPageSchema({
        name,
        description,
        path,
        items,
      })}
    />
  );
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { categorySlug, region } = await params;
  const category = await getCategoryShell(categorySlug);

  if (!category) {
    return {
      title: "دسته‌بندی پیدا نشد",
      robots: {
        index: false,
        follow: false,
        googleBot: {
          index: false,
          follow: false,
        },
      },
    };
  }

  const fromTerm = stripHtml(category.description);

  return makeMetadata({
    title: `خرید ${category.name} | قیمت روز`,
    description:
      fromTerm ||
      `خرید ${category.name} با قیمت روز، تحویل سریع و پشتیبانی هر روز هفته. مشاهده تمام محصولات ${category.name} در Arena2Battle.`,
    path: region === SEO_REGION ? `/${SEO_REGION}/${category.slug}` : undefined,
    noIndex: region !== SEO_REGION,
  });
}

export default async function CategoryArchivePage({
  params,
}: CategoryPageProps) {
  const { categorySlug, region } = await params;

  const categoryPromise = getCategoryShell(categorySlug);
  const heroTabsPromise = getCategoryHeroTabs(categorySlug);
  const productsPromise = getCategoryProducts(categorySlug, region);

  const [category, heroTabs] = await Promise.all([
    categoryPromise,
    heroTabsPromise,
  ]);

  if (!category) notFound();

  const { name, banners } = category;
  const canonicalPath = `/${SEO_REGION}/${category.slug}`;
  const plainDescription = stripHtml(category.description);

  return (
    <main className="container mx-auto px-6 max-w-site pb-12">
      {region === SEO_REGION && (
        <>
          <JsonLd
            data={breadcrumbSchema([
              {
                name: "فروشگاه",
                url: `/${SEO_REGION}`,
              },
              {
                name,
                url: canonicalPath,
              },
            ])}
          />

          <Suspense fallback={null}>
            <CategoryJsonLd
              name={`خرید ${name}`}
              description={plainDescription || undefined}
              path={canonicalPath}
              productsPromise={productsPromise}
            />
          </Suspense>
        </>
      )}

      <Breadcrumbs
        items={[
          {
            label: "فروشگاه",
            href: `/${region}`,
          },
          {
            label: name,
          },
        ]}
      />

      <CategoryHero
        banners={
          banners && banners.length > 0
            ? banners
            : [
                {
                  secondimage: "",
                  subtitle: "محصولات و خدمات",
                  link: "",
                  imageUrl: "",
                },
              ]
        }
      />

      <header className="sr-only">
        <h1>خرید {name}</h1>
      </header>

      <Suspense
        fallback={
          <div className="mt-3">
            <ProductGridSkeleton />
          </div>
        }
      >
        <CategoryProductGroups
          region={region}
          category={category}
          productsPromise={productsPromise}
          heroTabs={heroTabs}
        />
      </Suspense>

      {category.description && (
        <section className="cv-auto mt-12 border-t border-brand-surface_hover pt-6">
          <h2 className="mb-3 text-lg font-black text-white">
            درباره {name}
          </h2>

          <div
            className="prose max-w-none"
            dangerouslySetInnerHTML={{
              __html: category.description,
            }}
          />
        </section>
      )}
    </main>
  );
}
