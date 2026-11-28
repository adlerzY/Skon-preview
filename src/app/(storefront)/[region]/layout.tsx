import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import Header from "@/components/Header/Header";
import Footer from "@/components/Footer/Footer";
import RegionCookieSync from "@/components/Header/RegionCookieSync";
import { KNOWN_REGIONS } from "@/lib/regions";
import { DEFAULT_SEO_DESCRIPTION, SEO_REGION, makeMetadata, absoluteUrl } from "@/lib/seo/site";

export const revalidate = 900;

export function generateStaticParams() {
  return [{ region: SEO_REGION }];
}

export async function generateMetadata({ params }: { params: Promise<{ region: string }> }): Promise<Metadata> {
  const { region } = await params;
  const isSeoRegion = region === SEO_REGION;

  if (isSeoRegion) {
    return makeMetadata({
      title: "فروشگاه بازی و خدمات گیمینگ",
      description: DEFAULT_SEO_DESCRIPTION,
      path: `/${SEO_REGION}`,
    });
  }

  return {
    title: "فروشگاه بازی و خدمات گیمینگ",
    description: DEFAULT_SEO_DESCRIPTION,
    robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
    openGraph: {
      type: "website",
      locale: "fa_IR",
      siteName: "Arena2Battle",
      title: "فروشگاه بازی و خدمات گیمینگ | Arena2Battle",
      description: DEFAULT_SEO_DESCRIPTION,
      url: absoluteUrl(`/${region}`),
    },
  };
}

export default async function RegionLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ region: string }>;
}) {
  const { region } = await params;
  const activeRegion = region.toLowerCase();

  if (!KNOWN_REGIONS.includes(activeRegion)) notFound();

  return (
    <>
      <RegionCookieSync region={activeRegion} />
      <Header activeRegion={activeRegion} />
      <div className="flex-1">{children}</div>
      <Footer activeRegion={activeRegion} />
    </>
  );
}