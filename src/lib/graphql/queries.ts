import crypto from "node:crypto";
import { storefrontCache } from "@/lib/storefrontCache";
import { fetchGraphQL } from "./client";
import { formatProducts, sanitizeHtml } from "./utils";
import { extractTocAndInjectIds } from "@/lib/blogToc";
import type { HeaderCategoryNode, HeroTabItem, ProductNode } from "./types";
import { KNOWN_REGIONS } from "@/lib/regions";
import { cache } from "react";
import {
  CATEGORY_BASIC_FIELDS,
  PRODUCT_CARD_FIELDS,
  BANNER_FIELDS,
  HERO_TAB_FIELDS,
  CATEGORY_WITH_CHILDREN_FIELDS,
} from "./fragments";

interface Banner {
  title: string;
  secondimage: string;
  subtitle: string;
  imageUrl: string;
  link: string;
}

function safeBannerUrls(banners: Banner[]): Banner[] {
  return banners.map((b) => ({
    ...b,
    imageUrl: b.imageUrl ? encodeURI(b.imageUrl) : "",
    secondimage: b.secondimage ? encodeURI(b.secondimage) : "",
  }));
}

function safeHeroTabUrls(tabs: HeroTabItem[]): HeroTabItem[] {
  return tabs.map((t) => ({
    ...t,
    imageUrl: t.imageUrl ? encodeURI(t.imageUrl) : "",
  }));
}

function buildSlugTag(prefix: string, slug: string): string {
  let normalized = slug;
  try {
    normalized = decodeURIComponent(slug);
  } catch {
    normalized = slug;
  }

  const asciiPart = normalized
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  const hash = crypto.createHash("sha1").update(normalized).digest("hex").slice(0, 16);

  return asciiPart ? `${prefix}-${asciiPart}-${hash}` : `${prefix}-${hash}`;
}

const MAX_TAG_LENGTH = 256;
const PRODUCT_PRICING_TTL_SECONDS = 120;
const MAX_CATEGORY_PRODUCT_PAGES = 20;

function productTagVariants(prefix: string, slug: string): string[] {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    decoded = slug;
  }

  const encoded = encodeURIComponent(decoded);
  const lowerHex = encoded.replace(/%[0-9A-F]{2}/g, (m) => m.toLowerCase());

  const tags = [
    ...[slug, decoded, encoded, lowerHex].map((v) => `${prefix}-${v}`),
    buildSlugTag(prefix, slug),
  ];

  return Array.from(new Set(tags)).filter((t) => t.length <= MAX_TAG_LENGTH);
}

async function loadHeaderPublicNavigationData() {
  const data = await fetchGraphQL(
    `
      ${CATEGORY_BASIC_FIELDS}
      query GetHeaderPublicNavigationData {
        productCategories(where: { hideEmpty: true, parent: 0 }, first: 50) {
          nodes { ...CategoryBasicFields btlMenuOrder }
        }
        categories(where: { hideEmpty: true, parent: 0 }, first: 15) {
          nodes {
            name
            slug
            categoryImage { sourceUrl(size: "thumbnail") }
          }
        }
      }
    `,
    {},
    ["header-data"]
  );

  if (data === null) {
    throw new Error("دریافت منوی هدر با خطا مواجه شد");
  }

  const rawShopNodes: HeaderCategoryNode[] = data?.productCategories?.nodes ?? [];
  const shopNodes = rawShopNodes
    .map((cat, index) => ({ cat, index }))
    .sort((a, b) => {
      const aOrder = typeof a.cat.btlMenuOrder === "number" ? a.cat.btlMenuOrder : Number.MAX_SAFE_INTEGER;
      const bOrder = typeof b.cat.btlMenuOrder === "number" ? b.cat.btlMenuOrder : Number.MAX_SAFE_INTEGER;
      return aOrder - bOrder || a.index - b.index;
    })
    .map(({ cat }) => cat);
  const blogNodes: HeaderCategoryNode[] = data?.categories?.nodes ?? [];

  return {
    shopItems: shopNodes
      .filter((cat) => !["home", "uncategorized"].includes(cat.slug) && cat.image?.sourceUrl)
      .map((cat) => ({
        title: cat.name,
        img: cat.image!.sourceUrl,
        link: `/${cat.slug}`,
      })),
    blogItems: blogNodes
      .filter((cat) => cat.categoryImage?.sourceUrl)
      .map((cat) => ({
        title: cat.name,
        img: cat.categoryImage!.sourceUrl,
        link: `/blog/${cat.slug}`,
      })),
  };
}

async function loadHeaderRegionsData() {
  const data = await fetchGraphQL(
    `
      query GetHeaderRegionsData {
        allPaRegionShop(first: 10) {
          nodes { name title slug flagUrl }
        }
      }
    `,
    {},
    ["regions"]
  );

  if (data === null) {
    throw new Error("دریافت ریجن‌ها با خطا مواجه شد");
  }

  const regions = Array.isArray(data?.allPaRegionShop?.nodes)
    ? data.allPaRegionShop.nodes
        .map((r: Record<string, string>) => ({
          name: r.name || r.title,
          slug: r.slug,
          flagUrl: r.flagUrl || undefined,
        }))
        .filter((region: { slug: string }) =>
          KNOWN_REGIONS.includes(String(region.slug).toLowerCase())
        )
    : [];

  return { regions };
}

const cachedHeaderNavigation = storefrontCache(
  loadHeaderPublicNavigationData,
  ["header-public-navigation-data"],
  { tags: ["header-data"], revalidate: 900 }
);

const cachedHeaderRegions = storefrontCache(
  loadHeaderRegionsData,
  ["header-regions-data"],
  { tags: ["regions"], revalidate: 900 }
);

export const getHeaderPublicNavigationData = cache(cachedHeaderNavigation);

export const getHeaderRegionsData = cache(cachedHeaderRegions);

const cachedHomeHero = storefrontCache(
  async () => {
    const data = await fetchGraphQL(
      `
        ${BANNER_FIELDS}
        ${HERO_TAB_FIELDS}
        query GetHomeHero {
          homeBanners: productCategory(id: "home", idType: SLUG) {
            banners { ...BannerFields }
            heroTabs { ...HeroTabFields }
          }
        }
      `,
      {},
      ["banners", "home"],
      "force-cache"
    );

    if (!data) {
      throw new Error("دریافت بنرهای صفحه اصلی با خطا مواجه شد");
    }

    return {
      banners: safeBannerUrls(data.homeBanners?.banners ?? []),
      heroTabs: safeHeroTabUrls(data.homeBanners?.heroTabs ?? []),
    };
  },
  ["home-hero-data"],
  { tags: ["banners", "home"], revalidate: 900 }
);

export const getHomeHeroData = cache(async () => {
  try {
    return await cachedHomeHero();
  } catch (error) {
    console.error("getHomeHeroData failed:", error);
    return { banners: [] as Banner[], heroTabs: [] as HeroTabItem[] };
  }
});

const cachedHomeFeatured = storefrontCache(
  async (activeRegion: string) => {
    const data = await fetchGraphQL(
      `
        ${PRODUCT_CARD_FIELDS}
        query GetHomeFeatured($regionSlug: String) {
          featuredProducts: products(first: 12, where: { featured: true, status: "PUBLISH", regionSlug: $regionSlug }) {
            nodes { ...ProductCardFields }
          }
        }
      `,
      { regionSlug: activeRegion },
      ["products", "products-pricing", "home", "home-featured", "home-featured-pricing"],
      "no-store"
    );

    if (!data) {
      throw new Error("دریافت محصولات ویژه با خطا مواجه شد");
    }

    return formatProducts(
      data.featuredProducts?.nodes ?? [],
      true,
      activeRegion
    )
      .filter((p) => p.isAvailableInRegion !== false)
      .slice(0, 10);
  },
  ["home-featured-products-v2"],
  { tags: ["products", "products-pricing", "home", "home-featured", "home-featured-pricing"], revalidate: 300 }
);

export async function getHomeFeaturedProducts(activeRegion: string = "eu"): Promise<ProductNode[] | null> {
  try {
    return await cachedHomeFeatured(activeRegion);
  } catch (error) {
    console.error("getHomeFeaturedProducts failed:", error);
    return null;
  }
}

const cachedHomeLatest = storefrontCache(
  async (activeRegion: string) => {
    const data = await fetchGraphQL(
      `
        ${PRODUCT_CARD_FIELDS}
        query GetHomeLatest($regionSlug: String) {
          latestProducts: products(first: 12, where: { status: "PUBLISH", orderby: { field: DATE, order: DESC }, regionSlug: $regionSlug }) {
            nodes { ...ProductCardFields }
          }
        }
      `,
      { regionSlug: activeRegion },
      ["products", "products-pricing", "home", "home-latest", "home-latest-pricing"],
      "no-store"
    );

    if (!data) {
      throw new Error("دریافت جدیدترین محصولات با خطا مواجه شد");
    }

    return formatProducts(
      data.latestProducts?.nodes ?? [],
      true,
      activeRegion
    )
      .filter((p) => p.isAvailableInRegion !== false)
      .slice(0, 10);
  },
  ["home-latest-products-v2"],
  { tags: ["products", "products-pricing", "home", "home-latest", "home-latest-pricing"], revalidate: 300 }
);

export async function getHomeLatestProducts(activeRegion: string = "eu"): Promise<ProductNode[] | null> {
  try {
    return await cachedHomeLatest(activeRegion);
  } catch (error) {
    console.error("getHomeLatestProducts failed:", error);
    return null;
  }
}

const CATEGORY_SHELL_QUERY = `
  ${BANNER_FIELDS}
  query GetCategoryShell($id: ID!) {
    productCategory(id: $id, idType: SLUG) {
      id
      databaseId
      name
      slug
      count
      description
      banners { ...BannerFields }
      children(where: { hideEmpty: true }, first: 50) {
        nodes { id databaseId name slug count }
      }
    }
  }
`;

const CATEGORY_PRODUCTS_QUERY = `
  ${PRODUCT_CARD_FIELDS}
  query GetCategoryProducts($category: String, $regionSlug: String, $after: String, $first: Int!) {
    products(
      first: $first
      after: $after
      where: { category: $category, status: "PUBLISH", regionSlug: $regionSlug, orderby: { field: DATE, order: DESC } }
    ) {
      pageInfo { hasNextPage endCursor }
      nodes { ...ProductCardFields }
    }
  }
`;

async function loadCategoryShell(slug: string) {
  if (!slug) return null;

  const categoryTag = buildSlugTag("category", slug);

  const cached = storefrontCache(
    async () => {
      const data = await fetchGraphQL(
        CATEGORY_SHELL_QUERY,
        { id: slug },
        [categoryTag, "banners", buildSlugTag("banners", slug)]
      );

      if (data === null || !Object.prototype.hasOwnProperty.call(data, "productCategory")) {
        throw new Error(`دریافت اطلاعات دسته‌بندی «${slug}» با خطا مواجه شد`);
      }

      const category = data.productCategory;
      if (!category) return null;

      return {
        ...category,
        description: sanitizeHtml(category.description) ?? "",
        banners: safeBannerUrls(Array.isArray(category.banners) ? category.banners.filter(Boolean) : []),
      };
    },
    ["category-shell", slug],
    { tags: [categoryTag, "banners", buildSlugTag("banners", slug)], revalidate: 900 }
  );

  return cached();
}

export const getCategoryShell = cache(loadCategoryShell);

const RELATED_LIMIT = 5;

async function loadCategoryProducts(slug: string, activeRegion: string, related: boolean): Promise<ProductNode[]> {
  if (!slug) return [];

  const categoryTag = buildSlugTag("category", slug);
  const categoryPricingTag = buildSlugTag("category-pricing", slug);

  const cached = storefrontCache(
    async (): Promise<ProductNode[]> => {
      const collected: ProductNode[] = [];
      let after: string | null = null;

      // Cache six candidates per category and region. Exclude the current product
      // outside the cache so different product pages can share the result.
      const cursors = new Set<string>();
      for (let page = 0; page < MAX_CATEGORY_PRODUCT_PAGES; page += 1) {
        const first = related && page === 0 ? RELATED_LIMIT + 1 : 100;
        const data: any = await fetchGraphQL(
          CATEGORY_PRODUCTS_QUERY,
          { category: slug, regionSlug: activeRegion, after, first },
          ["products", "products-pricing", categoryTag, categoryPricingTag],
          "no-store"
        );

        if (!Array.isArray(data?.products?.nodes)) {
          throw new Error(`دریافت محصولات دسته‌بندی «${slug}» با خطا مواجه شد`);
        }

        const connection = data.products;
        const available = formatProducts(connection?.nodes ?? [], true, activeRegion)
          .filter(p => p.isAvailableInRegion !== false);
        collected.push(...available);
        if (related && collected.length > RELATED_LIMIT) return collected.slice(0, RELATED_LIMIT + 1);
        const cursor = connection?.pageInfo?.endCursor;
        if (!connection?.pageInfo?.hasNextPage || !cursor || cursors.has(cursor)) break;
        cursors.add(cursor);
        after = cursor;
      }
      return collected;
    },
    [related ? "category-related-v1" : "category-products-v2", slug, activeRegion],
    { tags: ["products", "products-pricing", categoryTag, categoryPricingTag], revalidate: 900 }
  );

  try {
    return await cached();
  } catch (error) {
    console.error("getCategoryProducts failed:", error);
    return [];
  }
}

export function getCategoryProducts(slug: string, activeRegion = "eu") {
  return loadCategoryProducts(slug, activeRegion, false);
}

export async function getRelatedProducts(slug: string, region: string, excludeSlug: string) {
  const candidates = await loadCategoryProducts(slug, region, true);
  return candidates.filter(product => product.slug !== excludeSlug).slice(0, RELATED_LIMIT);
}

export async function getProducts(categorySlug: string, activeRegion: string = "eu"): Promise<ProductNode[]> {
  return getCategoryProducts(categorySlug, activeRegion);
}

export async function getHeaderBlogCategories() {
  const cached = storefrontCache(
    async () => {
      const data = await fetchGraphQL(
        `
          query GetBlogCategories {
            categories(where: { hideEmpty: true, parent: 0 }, first: 15) {
              nodes {
                name
                slug
                categoryImage { sourceUrl(size: "thumbnail") }
              }
            }
          }
        `,
        {},
        ["header-data"]
      );

      const nodes: HeaderCategoryNode[] = data?.categories?.nodes ?? [];
      return nodes
        .filter((cat) => cat.categoryImage?.sourceUrl)
        .map((cat) => ({
          title: cat.name,
          img: cat.categoryImage!.sourceUrl,
          link: `/blog/${cat.slug}`,
        }));
    },
    ["header-blog-categories"],
    { tags: ["header-data"], revalidate: 900 }
  );

  return cached();
}

async function loadPostDetail(slug: string) {
  if (!slug) return null;

  const cached = storefrontCache(
    async () => {
      const data = await fetchGraphQL(
        `
          query GetPostDetail($id: ID!) {
            post(id: $id, idType: SLUG) {
              databaseId
              slug
              title
              content
              excerpt
              date
              modified
              commentsCount
              averageRating
              ratingCount
              featuredImage { node { sourceUrl } }
              categories {
                nodes {
                  databaseId
                  name
                  slug
                  categoryImage { sourceUrl(size: "thumbnail") }
                  parent { node { databaseId name slug } }
                }
              }
              tags {
                nodes { databaseId name slug }
              }
              author { node { name } }
            }
          }
        `,
        { id: slug },
        [`post-${slug}`]
      );

      if (data === null) {
        throw new Error(`دریافت اطلاعات مقاله «${slug}» با خطا مواجه شد`);
      }

      if (!data.post) return null;

      const sanitized = (sanitizeHtml(data.post.content) ?? "").replace(
        /<img\b(?![^>]*\sloading=)/gi,
        '<img loading="lazy" decoding="async"'
      );
      const { html, toc } = extractTocAndInjectIds(sanitized);

      return {
        ...data.post,
        content: html,
        toc,
        excerpt: sanitizeHtml(data.post.excerpt) ?? "",
      };
    },
    ["post-detail", slug],
    { tags: [`post-${slug}`], revalidate: 900 }
  );

  return cached();
}

export const getPostDetail = cache(loadPostDetail);

export async function getRelatedPosts(params: {
  categoryId: number;
  categorySlug: string;
  parentCategoryId?: number | null;
  parentCategorySlug?: string | null;
  excludeId: number;
  first?: number;
}) {
  const { categoryId, categorySlug, parentCategoryId, parentCategorySlug, excludeId, first = 6 } = params;

  const tags = [
    `blog-category-${categorySlug}`,
    ...(parentCategorySlug ? [`blog-category-${parentCategorySlug}`] : []),
  ];

  const cached = storefrontCache(
    async () => {
      const primary = await fetchGraphQL(
        `
          query GetRelatedPosts($categoryIn: [ID], $notIn: [ID], $first: Int) {
            posts(first: $first, where: { categoryIn: $categoryIn, notIn: $notIn, orderby: { field: DATE, order: DESC } }) {
              nodes {
                id databaseId title slug date
                featuredImage { node { sourceUrl } }
                categories(first: 1) { nodes { slug } }
              }
            }
          }
        `,
        { categoryIn: [categoryId], notIn: [excludeId], first },
        [`blog-category-${categorySlug}`]
      );

      let posts = primary?.posts?.nodes ?? [];

      if (posts.length < first && parentCategoryId && parentCategorySlug) {
        const already = [excludeId, ...posts.map((p: any) => p.databaseId)];
        const secondary = await fetchGraphQL(
          `
            query GetMoreRelatedPosts($categoryIn: [ID], $notIn: [ID], $first: Int) {
              posts(first: $first, where: { categoryIn: $categoryIn, notIn: $notIn, orderby: { field: DATE, order: DESC } }) {
                nodes {
                  id databaseId title slug date
                  featuredImage { node { sourceUrl } }
                  categories(first: 1) { nodes { slug } }
                }
              }
            }
          `,
          { categoryIn: [parentCategoryId], notIn: already, first: first - posts.length },
          [`blog-category-${parentCategorySlug}`]
        );
        posts = [...posts, ...(secondary?.posts?.nodes ?? [])];
      }

      return posts;
    },
    ["related-posts", String(categoryId), String(parentCategoryId ?? ""), String(excludeId), String(first)],
    { tags, revalidate: 900 }
  );

  return cached();
}

const PRODUCT_DETAIL_CONTENT_QUERY = `
  query GetProductDetailContent($id: ID!) {
    product(id: $id, idType: SLUG) {
      id
      databaseId
      name
      slug
      featured
      date
      shortDescription
      shortNotify

      image { sourceUrl(size: MEDIUM) }
      imageLarge: image { sourceUrl(size: LARGE) }

      productCategories(first: 10) {
        nodes {
          name
          slug
          image { sourceUrl(size: THUMBNAIL) }
          categoryImage { sourceUrl(size: "thumbnail") }
        }
      }

      description
      secondaryGallery { description imageUrl }
      galleryImages { nodes { sourceUrl(size: LARGE) } }
      attributes { nodes { name options } }
      averageRating
      reviewCount
      contentMatrix {
        columns { key label }
        items { name includedIn }
        image
      }
    }
  }
`;

const PRODUCT_DETAIL_PRICING_QUERY = `
  query GetProductDetailPricing($id: ID!) {
    product(id: $id, idType: SLUG) {
      databaseId

      ... on SimpleProduct {
        price
        regularPrice
        salePrice
      }

      ... on VariableProduct {
        price
        regularPrice
        salePrice

        variationCards {
          databaseId
          name
          slug
          price
          regularPrice
          salePrice
          imageUrl
          regionSlug

          giftPrice
          giftRegularPrice

          codePrice
          codeRegularPrice
          codeStockCount

          attributes {
            name
            taxonomy
            value
            slug
            flagUrl
          }
        }
      }
    }
  }
`;

interface ProductPricingSlice {
  price?: string;
  regularPrice?: string;
  salePrice?: string;
  parsedPrice: number | null;
  parsedRegularPrice: number | null;
  variationCards: ProductNode["variationCards"];
  isVariation: boolean;
  isAvailableInRegion: boolean;
}

const EMPTY_PRICING_SLICE: ProductPricingSlice = {
  parsedPrice: null,
  parsedRegularPrice: null,
  variationCards: [],
  isVariation: false,
  isAvailableInRegion: false,
};

async function getProductDetailContent(slug: string) {
  const cached = storefrontCache(
    async () => {
      const data = await fetchGraphQL(
        PRODUCT_DETAIL_CONTENT_QUERY,
        { id: slug },
        [`product-${slug}`]
      );

      if (data === null) {
        throw new Error(`دریافت اطلاعات محصول «${slug}» با خطا مواجه شد`);
      }

      if (!data.product) return null;

      const product = data.product;

      return {
        ...product,
        shortDescription: sanitizeHtml(product.shortDescription),
        description: sanitizeHtml(product.description),
        secondaryGallery: product.secondaryGallery
          ? product.secondaryGallery.map(
              (item: { description?: string; imageUrl?: string }) => ({
                ...item,
                description:
                  sanitizeHtml(item.description) ?? item.description,
              })
            )
          : product.secondaryGallery,
      };
    },
    ["product-detail-content", slug],
    { tags: [`product-${slug}`], revalidate: 900 }
  );

  return cached();
}

async function getProductDetailPricing(
  slug: string,
  activeRegion: string
): Promise<ProductPricingSlice | null> {
  const tags = productTagVariants("product-pricing", slug);

  const cached = storefrontCache(
    async (): Promise<ProductPricingSlice | null> => {
      const data = await fetchGraphQL(
        PRODUCT_DETAIL_PRICING_QUERY,
        { id: slug },
        [],
        "no-store"
      );

      if (data === null) {
        throw new Error(`دریافت قیمت محصول «${slug}» با خطا مواجه شد`);
      }

      if (!data.product) return null;

      const formatted = formatProducts(
        [data.product],
        false,
        activeRegion
      )[0];

      if (!formatted) return null;

      return {
        price: formatted.price,
        regularPrice: formatted.regularPrice,
        salePrice: formatted.salePrice,
        parsedPrice: formatted.parsedPrice ?? null,
        parsedRegularPrice: formatted.parsedRegularPrice ?? null,
        variationCards: formatted.variationCards ?? [],
        isVariation: Boolean(formatted.isVariation),
        isAvailableInRegion: formatted.isAvailableInRegion !== false,
      };
    },
    ["product-detail-pricing", slug, activeRegion],
    {
      tags,
      revalidate: PRODUCT_PRICING_TTL_SECONDS,
    }
  );

  return cached();
}

export async function getProductDetail(
  slug: string,
  activeRegion: string = "eu"
): Promise<ProductNode | null> {
  if (!slug) return null;

  const [content, pricing] = await Promise.all([
    getProductDetailContent(slug),
    getProductDetailPricing(slug, activeRegion),
  ]);

  if (!content) return null;

  return {
    ...content,
    ...(pricing ?? EMPTY_PRICING_SLICE),
  } as ProductNode;
}

export async function getRegions() {
  const cached = storefrontCache(
    async () => {
      const data = await fetchGraphQL(
        `
          query GetRegions {
            allPaRegionShop(first: 10) {
              nodes { name title slug flagUrl }
            }
          }
        `,
        {},
        ["regions"]
      );

      if (!data?.allPaRegionShop?.nodes) {
        console.error("getRegions: no data returned");
        return [];
      }

      return data.allPaRegionShop.nodes.map((r: Record<string, string>) => ({
        name: r.name || r.title,
        slug: r.slug,
        flagUrl: r.flagUrl || undefined,
      }));
    },
    ["regions"],
    { tags: ["regions"], revalidate: 900 }
  );

  return cached();
}

async function loadBlogCategoryArchive(slug: string) {
  if (!slug) return null;

  const cached = storefrontCache(
    async () => {
      const data = await fetchGraphQL(
        `
          ${CATEGORY_WITH_CHILDREN_FIELDS}
          query GetBlogCategoryWithChildren($id: ID!) {
            category(id: $id, idType: SLUG) {
              ...CategoryWithChildrenFields
            }
          }
        `,
        { id: slug },
        [`blog-category-${slug}`]
      );

      if (data === null) {
        throw new Error(`دریافت اطلاعات دسته‌بندی بلاگ «${slug}» با خطا مواجه شد`);
      }

      return data?.category ?? null;
    },
    ["blog-category-archive", slug],
    { tags: [`blog-category-${slug}`], revalidate: 900 }
  );

  return cached();
}

export const getBlogCategoryArchive = cache(loadBlogCategoryArchive);

async function loadBlogTagArchive(slug: string) {
  if (!slug) return null;

  const cached = storefrontCache(
    async () => {
      const data = await fetchGraphQL(
        `
          query GetBlogTag($id: ID!) {
            tag(id: $id, idType: SLUG) {
              databaseId
              name
              slug
            }
          }
        `,
        { id: slug },
        [`blog-tag-${slug}`]
      );

      if (data === null) {
        throw new Error(`دریافت اطلاعات تگ «${slug}» با خطا مواجه شد`);
      }

      return data?.tag ?? null;
    },
    ["blog-tag-archive", slug],
    { tags: [`blog-tag-${slug}`], revalidate: 900 }
  );

  return cached();
}

export const getBlogTagArchive = cache(loadBlogTagArchive);

export async function getAllBlogPosts(options: {
  search?: string;
  after?: string;
  categoryIds?: number[];
  categorySlugsForTags?: string[];
  tagSlugs?: string[];
} = {}) {
  const { search, after, categoryIds, categorySlugsForTags, tagSlugs } = options;
  const isSearch = Boolean(search);

  const tags = isSearch
    ? []
    : [
        ...(categorySlugsForTags && categorySlugsForTags.length
          ? categorySlugsForTags.map((slug) => `blog-category-${slug}`)
          : []),
        ...(tagSlugs && tagSlugs.length ? tagSlugs.map((slug) => `blog-tag-${slug}`) : []),
        ...(!categorySlugsForTags?.length && !tagSlugs?.length ? ["all-blog-posts"] : []),
      ];

  const data = await fetchGraphQL(
    `
      query GetAllBlogPosts($after: String, $search: String, $categoryIn: [ID], $tagSlugIn: [String]) {
        posts(first: 12, after: $after, where: { search: $search, categoryIn: $categoryIn, tagSlugIn: $tagSlugIn }) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id title slug date excerpt
            featuredImage { node { sourceUrl } }
            author { node { name } }
            categories(first: 1) { nodes { slug name } }
            commentsCount
          }
        }
      }
    `,
    { after, search, categoryIn: categoryIds, tagSlugIn: tagSlugs },
    tags,
    isSearch ? "no-store" : "force-cache"
  );

  return {
    posts: data?.posts?.nodes ?? [],
    pageInfo: data?.posts?.pageInfo ?? { hasNextPage: false, endCursor: null },
  };
}
