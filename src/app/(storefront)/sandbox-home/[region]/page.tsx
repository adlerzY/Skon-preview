import { notFound } from "next/navigation";
import { IS_STAGING } from "@/lib/staging";
import RegionLayout from "../../[region]/layout";
import Home, { generateMetadata } from "../../[region]/page";

export const dynamic = "force-dynamic";
export { generateMetadata };

export default function SandboxHome({ params }: Parameters<typeof Home>[0]) {
  if (!IS_STAGING) notFound();

  return (
    <RegionLayout params={params}>
      <Home params={params} />
    </RegionLayout>
  );
}
