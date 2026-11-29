import type { Metadata } from "next";
import DownloadPage from "@/views/DownloadPage";
import { makeMetadata, SEO_REGION } from "@/lib/seo/site";

interface DownloadRoutePageProps {
  params: Promise<{ region: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  return makeMetadata({
    title: "دانلود بازی",
    description: "دانلود بازی‌ها با لینک مستقیم و سرعت بالا در Arena2Battle.",
    noIndex: true,
  });
}
export default function Page() {
  return <DownloadPage />;
}
