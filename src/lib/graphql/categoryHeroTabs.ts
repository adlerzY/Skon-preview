import { storefrontCache } from "@/lib/storefrontCache";
import { cache } from "react";
import { fetchGraphQL } from "./client";
import { HERO_TAB_FIELDS } from "./fragments";
import type { HeroTabItem } from "./types";

function safeHeroTabUrls(tabs: HeroTabItem[]): HeroTabItem[] {
  return tabs.map((tab) => ({
    ...tab,
    imageUrl: tab.imageUrl ? encodeURI(tab.imageUrl) : "",
  }));
}

async function loadCategoryHeroTabs(slug: string): Promise<HeroTabItem[]> {
  if (!slug) return [];

  const cached = storefrontCache(
    async () => {
      const data = await fetchGraphQL(
        `
          ${HERO_TAB_FIELDS}
          query GetCategoryHeroTabs($id: ID!) {
            productCategory(id: $id, idType: SLUG) {
              heroTabs { ...HeroTabFields }
            }
          }
        `,
        { id: slug },
        ["banners"],
        "force-cache"
      );

      if (data === null) {
        throw new Error(`دریافت بنر دوم دسته‌بندی «${slug}» با خطا مواجه شد`);
      }

      return safeHeroTabUrls(data.productCategory?.heroTabs ?? []);
    },
    ["category-hero-tabs", slug],
    {
      tags: ["banners"],
      revalidate: 900,
    }
  );

  try {
    return await cached();
  } catch (error) {
    console.error("getCategoryHeroTabs failed:", error);
    return [];
  }
}

export const getCategoryHeroTabs = cache(loadCategoryHeroTabs);
