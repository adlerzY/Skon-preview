export function selectSeoCategory<T extends { slug?: string | null }>(
  categories?: readonly T[] | null
): T | undefined {
  if (!categories?.length) return undefined;
  return categories.find((category) => category.slug && !["uncategorized", "home"].includes(category.slug)) || categories[0];
}
