import { Suspense } from "react";
import type { Metadata } from "next";
import HomeHero from "@/components/home/HomeHero";
import HomeFeaturedGrid from "@/components/home/HomeFeaturedGrid";
import HomeSecondBanner from "@/components/home/HomeSecondBanner";
import HomeLatestGrid from "@/components/home/HomeLatestGrid";
import HomeSeoContent from "@/components/home/HomeSeoContent";
import JsonLd from "@/components/seo/JsonLd";
import { HeroLayoutShell, ProductGridLayoutShell } from "@/components/home/HomeSkeletons";
import { organizationSchema, websiteSchema } from "@/lib/seo/jsonld";
import { makeMetadata, DEFAULT_SEO_TITLE, DEFAULT_SEO_DESCRIPTION, SEO_REGION } from "@/lib/seo/site";

interface HomeProps {
  params: Promise<{ region: string }>;
}

export const revalidate = 300;

export async function generateMetadata({ params }: HomeProps): Promise<Metadata> {
  const { region } = await params;

  return makeMetadata({
    title: DEFAULT_SEO_TITLE,
    description: DEFAULT_SEO_DESCRIPTION,
    path: region === SEO_REGION ? `/${SEO_REGION}` : undefined,
    noIndex: region !== SEO_REGION,
  });
}

export default async function Home({ params }: HomeProps) {
  const { region } = await params;
  const isSeoRegion = region === SEO_REGION;

  return (
    <main className="container mx-auto px-6 max-w-site pb-0">
      {isSeoRegion && <JsonLd data={[websiteSchema(), organizationSchema()]} />}

      <h1 className="sr-only">آرنا2بتل | خرید بازی، گیفت کارت و خدمات گیمینگ</h1>

      <Suspense fallback={<HeroLayoutShell />}>
        <HomeHero />
      </Suspense>

      <section className="w-full my-4">
        <div className="flex items-center justify-between mt-5 mb-5">
          <h2 className="text-xl md:text-2xl font-bold text-white flex items-center gap-3">
            محصولات ویژه و پرطرفدار
          </h2>
        </div>
        <Suspense fallback={<ProductGridLayoutShell showTitle={false} />}>
          <HomeFeaturedGrid region={region} />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <HomeSecondBanner />
      </Suspense>

      <section className="w-full my-4">
        <div className="flex items-center justify-between mt-5 mb-5">
          <h2 className="text-xl md:text-2xl font-bold text-white flex items-center gap-3">
            جدیدترین محصولات
          </h2>
        </div>
        <Suspense fallback={<ProductGridLayoutShell showTitle={false} />}>
          <HomeLatestGrid region={region} />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <HomeSeoContent region={region} />
      </Suspense>
    </main>
  );
}
