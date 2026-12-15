import "server-only";
import { unstable_cache } from "next/cache";
import { IS_STAGING } from "@/lib/staging";

export const storefrontCache: typeof unstable_cache = IS_STAGING
  ? (load) => load
  : unstable_cache;
