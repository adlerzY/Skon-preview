import { absoluteUrl, SITE_NAME, SITE_NAME_FA, stripHtml } from "./site";
import type { ProductNode } from "@/lib/graphql";

const SITE_DESCRIPTION = "فروشگاه تخصصی بازی، گیفت‌کارت و خدمات گیمینگ برای گیمرهای ایرانی.";

function orgRef() {
  return { "@id": `${absoluteUrl("/")}#organization` };
}

function siteRef() {
  return { "@id": `${absoluteUrl("/")}#website` };
}

export function websiteSchema() {
  const siteUrl = absoluteUrl("/");
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteUrl}#website`,
    url: siteUrl,
    name: SITE_NAME,
    alternateName: [SITE_NAME_FA, "آرنا تو بتل", "Arena 2 Battle"],
    description: SITE_DESCRIPTION,
    inLanguage: "fa-IR",
    publisher: orgRef(),
  };
}

export function organizationSchema() {
  const siteUrl = absoluteUrl("/");
  const logo = absoluteUrl("/images/arena2battleLogo.webp");
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "OnlineStore"],
    "@id": `${siteUrl}#organization`,
    name: SITE_NAME,
    alternateName: [SITE_NAME_FA, "آرنا تو بتل"],
    url: siteUrl,
    logo: { "@type": "ImageObject", url: logo },
    image: logo,
    description: SITE_DESCRIPTION,
    email: "support@arena2battle.com",
    knowsLanguage: "fa",
    areaServed: { "@type": "Country", name: "IR" },
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@arena2battle.com",
        availableLanguage: ["fa"],
        areaServed: "IR",
        hoursAvailable: {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
          opens: "09:00",
          closes: "23:59",
        },
      },
    ],
    sameAs: ["https://t.me/Arena2BattleSupport"],
  };
}

export function breadcrumbSchema(items: Array<{ name: string; url: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.url),
    })),
  };
}

function tomanToIrr(value: number): string {
  return String(Math.max(0, Math.round(value * 10)));
}

export function productSchema(product: ProductNode, canonicalPath: string, categoryName?: string | null) {
  const url = absoluteUrl(canonicalPath);
  const imageUrls = [
    product.imageLarge?.sourceUrl,
    product.image?.sourceUrl,
    ...(product.galleryImages?.nodes ?? []).map((item) => item.sourceUrl),
  ]
    .filter((value, index, values): value is string => Boolean(value) && values.indexOf(value) === index)
    .slice(0, 8);
  const description = stripHtml(product.shortDescription || product.description || product.name);
  const validUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const offers =
    typeof product.parsedPrice === "number"
      ? {
          "@type": "Offer",
          url,
          priceCurrency: "IRR",
          price: tomanToIrr(product.parsedPrice),
          priceValidUntil: validUntil,
          itemCondition: "https://schema.org/NewCondition",
          availability:
            product.isAvailableInRegion === false
              ? "https://schema.org/OutOfStock"
              : "https://schema.org/InStock",
          seller: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
        }
      : undefined;

  const ratingValue = typeof product.averageRating === "number" ? product.averageRating : null;
  const reviewCount = typeof product.reviewCount === "number" ? product.reviewCount : 0;
  const aggregateRating =
    ratingValue !== null && reviewCount > 0 && ratingValue >= 1 && ratingValue <= 5
      ? {
          "@type": "AggregateRating",
          ratingValue,
          reviewCount,
          bestRating: 5,
          worstRating: 1,
        }
      : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.name,
    description: description.slice(0, 5000),
    url,
    sku: String(product.databaseId),
    ...(categoryName ? { category: categoryName } : {}),
    ...(imageUrls.length ? { image: imageUrls } : {}),
    ...(offers ? { offers } : {}),
    ...(aggregateRating ? { aggregateRating } : {}),
  };
}

export function articleSchema({
  title,
  description,
  url,
  image,
  datePublished,
  dateModified,
  authorName,
  section,
  keywords,
  wordCount,
}: {
  title: string;
  description?: string;
  url: string;
  image?: string | null;
  datePublished?: string | null;
  dateModified?: string | null;
  authorName?: string | null;
  section?: string | null;
  keywords?: string[];
  wordCount?: number;
}) {
  const pageUrl = absoluteUrl(url);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${pageUrl}#article`,
    mainEntityOfPage: { "@type": "WebPage", "@id": pageUrl },
    headline: title.slice(0, 110),
    description: description || title,
    url: pageUrl,
    ...(image ? { image: [absoluteUrl(image)] } : {}),
    ...(datePublished ? { datePublished } : {}),
    ...((dateModified || datePublished) ? { dateModified: dateModified || datePublished } : {}),
    author: authorName
      ? { "@type": "Person", name: authorName }
      : { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
    publisher: {
      "@type": "Organization",
      "@id": `${absoluteUrl("/")}#organization`,
      name: SITE_NAME,
      url: absoluteUrl("/"),
      logo: { "@type": "ImageObject", url: absoluteUrl("/images/arena2battleLogo.webp") },
    },
    isPartOf: siteRef(),
    inLanguage: "fa-IR",
    ...(section ? { articleSection: section } : {}),
    ...(keywords?.length ? { keywords: keywords.join(", ") } : {}),
    ...(wordCount ? { wordCount } : {}),
  };
}

export function collectionPageSchema({
  name,
  description,
  path,
  items,
}: {
  name: string;
  description?: string;
  path: string;
  items: Array<{ name: string; path: string }>;
}) {
  const url = absoluteUrl(path);
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#collection`,
    url,
    name,
    ...(description ? { description } : {}),
    inLanguage: "fa-IR",
    isPartOf: siteRef(),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(item.path),
        name: item.name,
      })),
    },
  };
}

export function faqSchema(items: Array<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

export function contactPageSchema(path: string) {
  const url = absoluteUrl(path);
  return {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    "@id": `${url}#contact`,
    url,
    name: "پشتیبانی Arena2Battle",
    inLanguage: "fa-IR",
    isPartOf: siteRef(),
    about: orgRef(),
  };
}