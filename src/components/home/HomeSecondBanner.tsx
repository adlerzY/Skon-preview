import CategoryHeroTabs from "@/components/CategoryHeroTabs";
import { getHomeHeroData } from "@/lib/graphql";

export default async function HomeSecondBanner() {
  const { heroTabs } = await getHomeHeroData();
  return <CategoryHeroTabs tabs={heroTabs ?? []} />;
}
