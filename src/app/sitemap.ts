import { IS_STAGING } from "@/lib/staging";
import type { MetadataRoute } from "next";
import { getSeoSitemapData } from "@/lib/graphql";
import { productSeoRegion } from "@/lib/regions";
import { absoluteUrl, SEO_REGION, selectSeoCategory } from "@/lib/seo/site";

export const dynamic = "force-dynamic";

function toDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function latest(dates: Array<Date | undefined>): Date | undefined {
  let result: Date | undefined;
  for (const date of dates) {
    if (date && (!result || date > result)) result = date;
  }
  return result;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (IS_STAGING) return [];
  const data = await getSeoSitemapData();

  const latestProduct = latest((data?.products ?? []).map((product) => toDate(product.modified)));
  const latestPost = latest((data?.blogPosts ?? []).map((post) => toDate(post.modified ?? post.date)));

  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl(`/${SEO_REGION}`), lastModified: latest([latestProduct, latestPost]) },
    { url: absoluteUrl(`/${SEO_REGION}/blog`), lastModified: latestPost },
    { url: absoluteUrl(`/${SEO_REGION}/support`) },
    { url: absoluteUrl(`/${SEO_REGION}/about`) },
    { url: absoluteUrl(`/${SEO_REGION}/terms`) },
  ];

  for (const category of data.productCategories) {
    entries.push({ url: absoluteUrl(`/${SEO_REGION}/${category.slug}`) });
  }

  for (const product of data.products) {
    const categorySlug = selectSeoCategory(product.categories)?.slug;
    if (!categorySlug) continue;
    entries.push({
      url: absoluteUrl(`/${productSeoRegion(product.offeredRegions)}/${categorySlug}/${product.slug}`),
      lastModified: toDate(product.modified),
      ...(product.image ? { images: [absoluteUrl(product.image)] } : {}),
    });
  }

  for (const category of data.blogCategories) {
    entries.push({ url: absoluteUrl(`/${SEO_REGION}/blog/${category.slug}`) });
  }

  for (const post of data.blogPosts) {
    const category = post.categories[0];
    if (!category) continue;
    const categorySlug = category.parent?.slug || category.slug;
    entries.push({
      url: absoluteUrl(`/${SEO_REGION}/blog/${categorySlug}/${post.slug}`),
      lastModified: toDate(post.modified) ?? toDate(post.date),
    });
  }

  return entries;
}