import { IS_STAGING } from "@/lib/staging";
import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo/site";
import { KNOWN_REGIONS } from "@/lib/regions";

export default function robots(): MetadataRoute.Robots {
  if (IS_STAGING) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/admin-login",
          "/my-account",
          "/cart",
          "/maintenance",
          ...KNOWN_REGIONS.map((region) => `/${region}/search`),
        ],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}