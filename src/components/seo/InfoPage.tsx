import type { ReactNode } from "react";
import Breadcrumbs from "@/components/seo/Breadcrumbs";
import JsonLd from "@/components/seo/JsonLd";
import { breadcrumbSchema } from "@/lib/seo/jsonld";
import { absoluteUrl, SEO_REGION } from "@/lib/seo/site";

export default function InfoPage({
  region,
  slug,
  title,
  children,
}: {
  region: string;
  slug: string;
  title: string;
  children: ReactNode;
}) {
  const path = `/${SEO_REGION}/${slug}`;

  return (
    <main className="container mx-auto px-6 max-w-site py-8 text-white" dir="rtl">
      {region === SEO_REGION && (
        <JsonLd
          data={[
            {
              "@context": "https://schema.org",
              "@type": slug === "about" ? "AboutPage" : "WebPage",
              "@id": `${absoluteUrl(path)}#webpage`,
              url: absoluteUrl(path),
              name: title,
              inLanguage: "fa-IR",
              isPartOf: { "@id": `${absoluteUrl("/")}#website` },
            },
            breadcrumbSchema([
              { name: "فروشگاه", url: `/${SEO_REGION}` },
              { name: title, url: path },
            ]),
          ]}
        />
      )}
      <Breadcrumbs items={[{ label: "فروشگاه", href: `/${region}` }, { label: title }]} />
      <h1 className="mb-6 text-3xl font-bold text-brand-blue">{title}</h1>
      <div className="prose max-w-none">{children}</div>
    </main>
  );
}