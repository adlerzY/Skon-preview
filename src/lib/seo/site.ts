import type { Metadata, Viewport } from "next";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://arena2battle.com").replace(/\/+$/, "");
export const SITE_NAME = "Arena2Battle";
export const SITE_NAME_FA = "آرنا2بتل";
export const DEFAULT_SEO_TITLE = "آرنا2بتل | Arena2Battle - خرید بازی، گیفت کارت و خدمات گیمینگ";
export const DEFAULT_SEO_DESCRIPTION = "فروشگاه تخصصی خرید بازی، گیفت‌کارت و خدمات گیمینگ با تحویل سریع، قیمت روز و پشتیبانی هر روز هفته. خرید امن از آرنا2بتل.";
export const DEFAULT_OG_DESCRIPTION = "خرید بازی، گیفت‌کارت و خدمات گیمینگ از Arena2Battle با تحویل سریع و پشتیبانی.";
export const DEFAULT_OG_IMAGE = "/images/og-default.jpg";
export const SEO_REGION = "eu";

export function selectSeoCategory<T extends { slug?: string | null }>(
  categories?: readonly T[] | null
): T | undefined {
  if (!categories?.length) return undefined;
  return categories.find((category) => category.slug && !["uncategorized", "home"].includes(category.slug)) || categories[0];
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
  themeColor: "#111215",
};

export function absoluteUrl(path = "/"): string {
  try {
    return new URL(path, `${SITE_URL}/`).toString();
  } catch {
    const normalized = path.startsWith("/") ? path : `/${path}`;
    return `${SITE_URL}${normalized}`;
  }
}

export function stripHtml(value?: string | null): string {
  if (!value) return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function makeDescription(value: string | null | undefined, fallback = DEFAULT_SEO_DESCRIPTION): string {
  const cleaned = stripHtml(value);
  if (!cleaned) return fallback;
  if (cleaned.length <= 160) return cleaned;
  const cut = cleaned.slice(0, 157);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 100 ? cut.slice(0, lastSpace) : cut).trimEnd()}...`;
}

interface MakeMetadataInput {
  title: string;
  description?: string | null;
  path?: string;
  image?: string | null;
  noIndex?: boolean;
  type?: "website" | "article";
  publishedTime?: string | null;
  modifiedTime?: string | null;
  authors?: string[];
  section?: string | null;
  tags?: string[];
}

export function makeMetadata(input: MakeMetadataInput): Metadata {
  const {
    title,
    description,
    path,
    image,
    noIndex = false,
    type = "website",
    publishedTime,
    modifiedTime,
    authors,
    section,
    tags,
  } = input;

  const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
  const canonical = path ? absoluteUrl(path) : undefined;
  const resolvedDescription = makeDescription(description, DEFAULT_SEO_DESCRIPTION);
  const resolvedImage = absoluteUrl(image || DEFAULT_OG_IMAGE);

  const shared = {
    locale: "fa_IR",
    siteName: SITE_NAME,
    title: fullTitle,
    description: resolvedDescription,
    images: [{ url: resolvedImage, alt: title }],
    ...(canonical ? { url: canonical } : {}),
  };

  const openGraph: Metadata["openGraph"] =
    type === "article"
      ? {
          ...shared,
          type: "article",
          ...(publishedTime ? { publishedTime } : {}),
          ...(modifiedTime ? { modifiedTime } : {}),
          ...(authors?.length ? { authors } : {}),
          ...(section ? { section } : {}),
          ...(tags?.length ? { tags } : {}),
        }
      : { ...shared, type: "website" };

  return {
    title: { absolute: fullTitle },
    description: resolvedDescription,
    ...(canonical ? { alternates: { canonical } } : {}),
    robots: noIndex
      ? {
          index: false,
          follow: true,
          googleBot: { index: false, follow: true },
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
          },
        },
    openGraph,
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: resolvedDescription,
      images: [resolvedImage],
    },
  };
}