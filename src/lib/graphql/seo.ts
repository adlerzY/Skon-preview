import "server-only";
import { storefrontCache } from "@/lib/storefrontCache";
import { fetchGraphQL } from "./client";

export interface SeoProductCategoryIndexItem {
  slug: string;
  name: string;
  count?: number | null;
}

export interface SeoBlogCategoryIndexItem {
  slug: string;
  name: string;
  count?: number | null;
}

export interface SeoBlogPostIndexItem {
  slug: string;
  date?: string | null;
  modified?: string | null;
  categories: Array<{ slug: string; name: string; parent?: { slug: string; name: string } | null }>;
}

export interface SeoProductIndexItem {
  offeredRegions?: string[];
  slug: string;
  modified?: string | null;
  image?: string | null;
  categories: Array<{ slug: string; name: string }>;
}

function nextSitemapCursor(
  pageInfo: { hasNextPage?: boolean; endCursor?: string | null } | null | undefined,
  cursors: Set<string>,
  maxPages: number,
  index: string,
): string | null {
  if (pageInfo?.hasNextPage === false) return null;
  const cursor = pageInfo?.endCursor;
  if (pageInfo?.hasNextPage !== true || typeof cursor !== "string" || !cursor ||
      cursors.has(cursor) || cursors.size + 1 >= maxPages) {
    throw new Error("sitemap_" + index + "_incomplete");
  }
  cursors.add(cursor);
  return cursor;
}

async function loadProductIndex() {
  const items: SeoProductIndexItem[] = [];
  let after: string | null = null;

  let legacy = false;
  const cursors = new Set<string>();
  const query = (cursor: string | null, useCards: boolean) => fetchGraphQL(
    `query GetSeoProductIndex($after: String) {
      products(first: ${useCards ? 24 : 100}, after: $after, where: { status: "PUBLISH", orderby: { field: DATE, order: DESC } }) {
        pageInfo { hasNextPage endCursor }
        nodes {
          slug
          ${useCards ? "" : "... on ContentNode { modified }"}
          image { sourceUrl(size: LARGE) }
          ... on Product { productCategories(first: 10) { nodes { slug name } } }
          ... on VariableProduct {
            ${useCards ? "variationCards { regionSlug }" : "btlOfferedRegions"}
          }
        }
      }
    }`,
    { after: cursor }, [], "no-store"
  );

  do {
    let data = await query(after, legacy);
    // Older schemas may lack both the lightweight region field and modified.
    // Retry an empty first page too, but never mix cursors from different orderings.
    const nodes = data?.products?.nodes;
    if (!legacy && (!Array.isArray(nodes) || (!after && nodes.length === 0)
      || nodes.some((node: any) => node?.btlOfferedRegions === null || !Array.isArray(node?.productCategories?.nodes)))) {
      legacy = true;
      items.length = 0;
      cursors.clear();
      after = null;
      data = await query(null, true);
    }
    if (!Array.isArray(data?.products?.nodes)) throw new Error("sitemap_products_unavailable");

    for (const product of data.products?.nodes ?? []) {
      if (typeof product?.slug !== "string" || !product.slug || !Array.isArray(product.productCategories?.nodes)) {
        throw new Error("sitemap_product_incomplete");
      }
      if (product.btlOfferedRegions === null || product.variationCards === null) throw new Error("sitemap_regions_unavailable");
      const categories = (product.productCategories?.nodes ?? [])
        .filter((category: any) => typeof category?.slug === "string" && category.slug)
        .map((category: any) => ({ slug: category.slug, name: category.name || category.slug }));
      if (categories.length === 0) continue;
      items.push({
        slug: product.slug,
        offeredRegions: legacy
          ? product.variationCards?.map((card: { regionSlug?: string }) => card.regionSlug)
          : product.btlOfferedRegions,
        modified: product.modified ?? null,
        image: product.image?.sourceUrl ?? null,
        categories,
      });
    }

    after = nextSitemapCursor(data.products.pageInfo, cursors, legacy ? 417 : 100, "products");
  } while (after !== null);

  return items;
}

async function loadProductCategoryIndex() {
  const items: SeoProductCategoryIndexItem[] = [];
  let after: string | null = null;
  const cursors = new Set<string>();

  do {
    const data = await fetchGraphQL(
      `
        query GetSeoProductCategoryIndex($after: String) {
          productCategories(first: 100, after: $after, where: { hideEmpty: true }) {
            pageInfo { hasNextPage endCursor }
            nodes { slug name count }
          }
        }
      `,
      { after },
      ["seo-sitemap-categories"],
      "no-store"
    );

    if (!Array.isArray(data?.productCategories?.nodes)) throw new Error("sitemap_productCategories_unavailable");

    for (const category of data.productCategories?.nodes ?? []) {
      if (typeof category?.slug !== "string" || !category.slug || ["home", "uncategorized"].includes(category.slug)) continue;
      items.push({ slug: category.slug, name: category.name || category.slug, count: category.count ?? null });
    }

    after = nextSitemapCursor(data.productCategories.pageInfo, cursors, 100, "productCategories");
  } while (after !== null);

  return items;
}

async function loadBlogCategoryIndex() {
  const items: SeoBlogCategoryIndexItem[] = [];
  let after: string | null = null;
  const cursors = new Set<string>();

  do {
    const data = await fetchGraphQL(
      `
        query GetSeoBlogCategoryIndex($after: String) {
          categories(first: 100, after: $after, where: { hideEmpty: true }) {
            pageInfo { hasNextPage endCursor }
            nodes { slug name count }
          }
        }
      `,
      { after },
      ["seo-sitemap-blog-categories"],
      "no-store"
    );

    if (!Array.isArray(data?.categories?.nodes)) throw new Error("sitemap_categories_unavailable");

    for (const category of data.categories?.nodes ?? []) {
      if (typeof category?.slug !== "string" || !category.slug || category.slug === "uncategorized") continue;
      items.push({ slug: category.slug, name: category.name || category.slug, count: category.count ?? null });
    }

    after = nextSitemapCursor(data.categories.pageInfo, cursors, 100, "categories");
  } while (after !== null);

  return items;
}

async function loadBlogPostIndex() {
  const items: SeoBlogPostIndexItem[] = [];
  let after: string | null = null;
  const cursors = new Set<string>();

  do {
    const data = await fetchGraphQL(
      `
        query GetSeoBlogPostIndex($after: String) {
          posts(first: 100, after: $after, where: { status: PUBLISH }) {
            pageInfo { hasNextPage endCursor }
            nodes {
              slug
              date
              modified
              categories(first: 1) {
                nodes {
                  slug
                  name
                  parent { node { slug name } }
                }
              }
            }
          }
        }
      `,
      { after },
      ["seo-sitemap-posts"],
      "no-store"
    );

    if (!Array.isArray(data?.posts?.nodes)) throw new Error("sitemap_posts_unavailable");

    for (const post of data.posts?.nodes ?? []) {
      if (typeof post?.slug !== "string" || !post.slug) continue;
      const categories = (post.categories?.nodes ?? [])
        .filter((category: any) => typeof category?.slug === "string" && category.slug)
        .map((category: any) => ({
          slug: category.slug,
          name: category.name || category.slug,
          parent: category.parent?.node?.slug
            ? { slug: category.parent.node.slug, name: category.parent.node.name || category.parent.node.slug }
            : null,
        }));
      if (categories.length === 0) continue;
      items.push({ slug: post.slug, date: post.date ?? null, modified: post.modified ?? null, categories });
    }

    after = nextSitemapCursor(data.posts.pageInfo, cursors, 100, "posts");
  } while (after !== null);

  return items;
}

export async function getSeoSitemapData() {
  const cached = storefrontCache(
    async () => {
      // Only the complete index is cached. Refresh independent sections concurrently.
      const [products, productCategories, blogCategories, blogPosts] = await Promise.all([
        loadProductIndex(), loadProductCategoryIndex(), loadBlogCategoryIndex(), loadBlogPostIndex(),
      ]);

      if (!products.length && productCategories.some(category => (category.count ?? 0) > 0)) {
        throw new Error("sitemap_products_missing_from_catalog");
      }
      if (products.length === 0 && productCategories.length === 0 && blogPosts.length === 0) {
        throw new Error("sitemap_data_unavailable");
      }

      return { products, productCategories, blogCategories, blogPosts };
    },
    ["seo-sitemap-data-v4"],
    { tags: ["seo-sitemap"], revalidate: 1800 }
  );

  return cached();
}
