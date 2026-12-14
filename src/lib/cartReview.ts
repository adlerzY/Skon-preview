import type { CartItem } from "@/context/CartContext";

export type Review =
  | { kind: "price"; price: number; regularPrice: number }
  | { kind: "stock" | "unavailable" };

export type Snapshot = {
  price?: number;
  regularPrice?: number;
  maxQuantity?: number | null;
  review?: Review | null;
};

interface Quote {
  index: number;
  productId: number;
  variationId?: number;
  quantity: number;
  deliveryMethod?: string;
  unitPrice?: number | null;
  regularPrice?: number | null;
  availableQuantity?: number | null;
  status: string;
}

// Resolve indices against the exact payload sent, never a later cart order.
export function reviewCart(sent: CartItem[], quotes: Quote[]) {
  if (!Array.isArray(quotes) || sent.length !== quotes.length) return null;
  const updates = new Map<string, Snapshot>();
  for (const quote of quotes) {
    const row = sent[quote.index];
    if (!row || updates.has(row.id) || row.productId !== quote.productId ||
        (row.variationId || 0) !== (quote.variationId || 0) || row.quantity !== quote.quantity) return null;
    const maxQuantity = quote.availableQuantity ?? null;
    if (quote.status === "unavailable" || quote.status === "out_of_stock") {
      updates.set(row.id, { maxQuantity, review: { kind: quote.status === "unavailable" ? "unavailable" : "stock" } });
      continue;
    }
    if (quote.deliveryMethod !== row.deliveryMethod) return null;
    const price = quote.unitPrice;
    if (!["ok", "price_changed"].includes(quote.status) ||
        typeof price !== "number" || !Number.isFinite(price) || price < 0) return null;
    const regularPrice = quote.regularPrice ?? price;
    updates.set(row.id, price > row.price
      ? { maxQuantity, review: { kind: "price", price, regularPrice } }
      : { maxQuantity, price, regularPrice, review: null });
  }
  return updates;
}

export function payableItems(cart: CartItem[]) {
  return cart.filter(item => !item.review);
}
