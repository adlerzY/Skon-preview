import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import Header from "@/components/Header/Header";
import Footer from "@/components/Footer/Footer";
import RegionCookieSync from "@/components/Header/RegionCookieSync";
import { KNOWN_REGIONS } from "@/lib/regions";
import { IS_STAGING } from "@/lib/staging";
import { DEFAULT_SEO_DESCRIPTION, makeMetadata, SEO_REGION } from "@/lib/seo/site";

export const revalidate = 900;

export function generateStaticParams() {
  return IS_STAGING ? [] : [{ region: SEO_REGION }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ region: string }>;
}): Promise<Metadata> {
  const { region } = await params;

  return makeMetadata({
    title: "فروشگاه بازی و خدمات گیمینگ",
    description: DEFAULT_SEO_DESCRIPTION,
    path: region === SEO_REGION ? `/${SEO_REGION}` : undefined,
    noIndex: region !== SEO_REGION,
  });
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
