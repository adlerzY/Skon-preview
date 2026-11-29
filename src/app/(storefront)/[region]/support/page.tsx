import type { Metadata } from "next";
import SupportPage from "@/views/SupportPage";
import { makeMetadata, SEO_REGION } from "@/lib/seo/site";

interface SupportRoutePageProps {
  params: Promise<{ region: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return makeMetadata({
    title: "پشتیبانی",
    description: "ارتباط با پشتیبانی Arena2Battle برای سفارش‌ها، تحویل و مشکلات فنی.",
    path: `/${SEO_REGION}/support`,
  });
}

export default async function Page({ params }: SupportRoutePageProps) {
  const { region } = await params;
  return <SupportPage region={region} />;
}
