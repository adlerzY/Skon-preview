export const NEW_PRODUCT_WINDOW_MS = 15 * 24 * 60 * 60 * 1000;

export function isNewProduct(date: string | null | undefined, nowMs: number): boolean {
  if (!date || !Number.isFinite(nowMs)) return false;

  const productTime = new Date(date).getTime();
  return productTime > 0 && nowMs - productTime < NEW_PRODUCT_WINDOW_MS;
}

export function countNewProductDates(
  dates: ReadonlyArray<string | null | undefined>,
  nowMs: number,
): number {
  let count = 0;

  for (const date of dates) {
    if (isNewProduct(date, nowMs)) count += 1;
  }

  return count;
}
