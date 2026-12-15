export const REGION_REGISTRY = {
  eu: { label: "اروپا", currency: "EUR", symbol: "€", aliases: ["eu", "eu-global", "اروپا", "europe"] },
  us: { label: "آمریکا", currency: "USD", symbol: "$", aliases: ["us", "امریکا", "آمریکا", "america", "usa"] },
  ua: { label: "اوکراین", currency: "UAH", symbol: "₴", aliases: ["ua", "اوکراین", "ukraine"] },
} as const;

export const REGION_ALIASES: Record<string, readonly string[]> = {
  eu: REGION_REGISTRY.eu.aliases,
  us: REGION_REGISTRY.us.aliases,
  ua: REGION_REGISTRY.ua.aliases,
};

export const KNOWN_REGIONS = Object.keys(REGION_REGISTRY);
export const DEFAULT_REGION = "eu";

export function regionLabel(slug: string): string {
  const key = normalizeRegionToken(slug);
  return isKnownRegion(key) ? REGION_REGISTRY[key as keyof typeof REGION_REGISTRY].label : slug;
}

const tokenCache = new Map<string, string>();

function decodeToken(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function normalizeRegionToken(value?: string | null): string {
  if (!value) return "";
  const cached = tokenCache.get(value);
  if (cached !== undefined) return cached;

  const normalized = decodeToken(value.trim())
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .toLowerCase();

  let result = normalized;
  if (normalized) {
    const tokens = normalized.split(/[^\p{L}\p{N}-]+/u).filter(Boolean);
    outer: for (const [canonical, aliases] of Object.entries(REGION_ALIASES)) {
      for (const alias of aliases) {
        if (normalized === alias || tokens.includes(alias) || (alias.length > 3 && normalized.includes(alias))) {
          result = canonical;
          break outer;
        }
      }
    }
  }

  if (tokenCache.size > 500) tokenCache.clear();
  tokenCache.set(value, result);
  return result;
}

export function regionsMatch(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  return normalizeRegionToken(a) === normalizeRegionToken(b);
}

export function isKnownRegion(value?: string | null): value is string {
  return !!value && KNOWN_REGIONS.includes(value.toLowerCase());
}

// A temporary stock-out must not move an indexed product to another URL.
export function productSeoRegion(slugs?: readonly (string | null | undefined)[] | null): string {
  const regions = new Set((slugs ?? []).map(normalizeRegionToken));
  return regions.has(DEFAULT_REGION) ? DEFAULT_REGION :
    KNOWN_REGIONS.find(slug => regions.has(slug)) ?? DEFAULT_REGION;
}