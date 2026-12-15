"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from "react";
import { getClientCookie, removeClientCookie } from "@/lib/cookies";
import { saveCredentials, getCredentials, removeCredentials } from "@/lib/secureCartStorage";
import { useToast } from "@/context/ToastContext";
import { payableItems, type Review, type Snapshot } from "@/lib/cartReview";
import { MAX_CART_QUANTITY } from "@/lib/cartLimits";

const CART_COOKIE = "a2b_cart";
const CART_STORAGE_KEY = "a2b_cart_v2";
const STAGING_CART_STORAGE_KEY = "a2b_sandbox_cart_v2";
const CART_STORAGE_VERSION = 2;
const CART_STORAGE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CART_ITEMS = 10;

const CAP_MESSAGE = `کاربر گرامی، سقف خرید ${MAX_CART_QUANTITY.toLocaleString("fa-IR")} عدد می‌باشد`;

export interface CartItem {
  review?: Review;
  productPath?: string;
  id: string;
  productId: number;
  variationId?: number;
  name: string;
  imageUrl?: string;
  price: number;
  regularPrice?: number;
  quantity: number;
  maxQuantity?: number;
  deliveryMethod: "direct" | "gift" | "code" | string;
  region?: string;
  variationName?: string;
  customFields?: {
    email?: string;
    password?: string;
    battleTag?: string;
    [key: string]: any;
  };
}

export type NewCartItem = Omit<CartItem, "id" | "quantity">;

function generateItemId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function itemsMatch(a: NewCartItem, b: CartItem): boolean {
  const ac = a.customFields || {};
  const bc = b.customFields || {};
  return (
    !b.review && a.productId === b.productId &&
    (a.variationId || 0) === (b.variationId || 0) &&
    a.deliveryMethod === b.deliveryMethod &&
    (a.region || "") === (b.region || "") &&
    (ac.email || "") === (bc.email || "") &&
    (ac.password || "") === (bc.password || "") &&
    (ac.battleTag || "") === (bc.battleTag || "")
  );
}

function stripSensitiveFields(item: CartItem): CartItem {
  const { customFields, ...rest } = item;
  return rest as CartItem;
}

function isValidCartItem(item: unknown): item is CartItem {
  return typeof item === "object" && item !== null && "productId" in item && "quantity" in item;
}

function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray(parsed.items)
        ? parsed.items
        : [];
    return items.filter(isValidCartItem).slice(0, MAX_CART_ITEMS);
  } catch {
    return [];
  }
}

function readStoredCart(isStaging: boolean): CartItem[] {
  if (typeof window === "undefined") return [];
  const storageKey = isStaging ? STAGING_CART_STORAGE_KEY : CART_STORAGE_KEY;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.version === CART_STORAGE_VERSION && typeof parsed?.savedAt === "number") {
        if (Date.now() - parsed.savedAt <= CART_STORAGE_TTL_MS) {
          return parseStoredCart(JSON.stringify(parsed.items));
        }
        window.localStorage.removeItem(storageKey);
      }
    }
  } catch {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {}
  }

  if (isStaging) return [];

  const legacy = parseStoredCart(getClientCookie(CART_COOKIE));
  if (legacy.length) {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({
        version: CART_STORAGE_VERSION,
        savedAt: Date.now(),
        items: legacy.map(stripSensitiveFields).slice(0, MAX_CART_ITEMS),
      }));
      removeClientCookie(CART_COOKIE);
    } catch {}
  }
  return legacy;
}

function persistCart(items: CartItem[], isStaging: boolean): void {
  if (typeof window === "undefined") return;
  try {
    const sanitized = items.slice(0, MAX_CART_ITEMS).map(stripSensitiveFields);
    window.localStorage.setItem(isStaging ? STAGING_CART_STORAGE_KEY : CART_STORAGE_KEY, JSON.stringify({
      version: CART_STORAGE_VERSION,
      savedAt: Date.now(),
      items: sanitized,
    }));
    if (!isStaging) removeClientCookie(CART_COOKIE);
  } catch {}
}

export function itemNeedsCredentials(item: CartItem): boolean {
  if (item.deliveryMethod === "direct") {
    return !item.customFields?.email || !item.customFields?.password;
  }
  if (item.deliveryMethod === "gift") {
    return !item.customFields?.battleTag;
  }
  return false;
}

interface CartContextType {
  cart: CartItem[];
  isReady: boolean;
  isStaging: boolean;
  addToCart: (item: NewCartItem, quantity?: number) => boolean;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  updateCredentials: (id: string, credentials: NonNullable<CartItem["customFields"]>) => void;
  updateItemSnapshot: (id: string, snapshot: Snapshot) => void;
  removePurchased: (ids: string[]) => void;
  clearCart: () => void;
  clearSensitiveCredentials: () => void;
  totalPrice: number;
  totalQuantity: number;
  isCartFull: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode; isStaging?: boolean }> = ({ children, isStaging = false }) => {
  const { showToast } = useToast();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isMounted, setIsMounted] = useState(false);
  const cartRef = useRef<CartItem[]>([]);

  const commit = useCallback((updater: (previous: CartItem[]) => CartItem[]) => {
    const next = updater(cartRef.current);
    if (next === cartRef.current) return;
    cartRef.current = next;
    setCart(next);
  }, []);

  useEffect(() => {
    const stored = readStoredCart(isStaging);
    const hydrated = stored.map((item) => ({
      ...item,
      customFields: isStaging ? undefined : getCredentials(item.id) ?? undefined,
    }));
    cartRef.current = hydrated;
    setCart(hydrated);
    setIsMounted(true);
  }, [isStaging]);

  useEffect(() => {
    if (!isMounted) return;
    const timer = setTimeout(() => {
      persistCart(cart, isStaging);
    }, 150);
    return () => clearTimeout(timer);
  }, [cart, isMounted, isStaging]);

  const addToCart = useCallback(
    (item: NewCartItem, quantity: number = 1): boolean => {
      if (isStaging) item = { ...item, customFields: undefined };
      const requested = Math.max(1, Math.floor(quantity) || 1);
      const currentTotal = cartRef.current.reduce((sum, entry) => sum + entry.quantity, 0);

      if (currentTotal >= MAX_CART_QUANTITY) {
        showToast(CAP_MESSAGE, "error");
        return false;
      }

      const existing = cartRef.current.find((entry) => itemsMatch(item, entry));
      let addQty = Math.min(requested, MAX_CART_QUANTITY - currentTotal);

      if (typeof item.maxQuantity === "number") {
        const room = item.maxQuantity - (existing?.quantity ?? 0);
        if (room <= 0) {
          showToast(`موجودی این محصول محدود به ${item.maxQuantity.toLocaleString("fa-IR")} عدد است`, "error");
          return false;
        }
        addQty = Math.min(addQty, room);
      }

      if (addQty < requested) showToast(CAP_MESSAGE, "error");

      const id = existing ? existing.id : generateItemId();

      if (item.customFields) {
        saveCredentials(id, item.customFields);
      }

      commit((previous) => {
        const existingIndex = previous.findIndex((entry) => entry.id === id);
        if (existingIndex !== -1) {
          return previous.map((entry, index) =>
            index === existingIndex ? { ...entry, quantity: entry.quantity + addQty } : entry
          );
        }
        if (previous.length >= MAX_CART_ITEMS) return previous;
        return [...previous, { ...item, id, quantity: addQty }];
      });

      return true;
    },
    [showToast, commit, isStaging]
  );

  const removeFromCart = useCallback(
    (id: string) => {
      if (!isStaging) removeCredentials(id);
      commit((previous) => previous.filter((item) => item.id !== id));
    },
    [commit, isStaging]
  );

  const updateQuantity = useCallback(
    (id: string, quantity: number) => {
      if (quantity <= 0) {
        removeFromCart(id);
        return;
      }

      const currentCart = cartRef.current;
      const target = currentCart.find((item) => item.id === id);
      if (!target) return;

      const otherTotal = currentCart.reduce((sum, item) => (item.id === id ? sum : sum + item.quantity), 0);
      let capped = Math.min(quantity, Math.max(0, MAX_CART_QUANTITY - otherTotal));
      let cappedByStock = false;

      if (typeof target.maxQuantity === "number" && capped > target.maxQuantity) {
        capped = target.maxQuantity;
        cappedByStock = true;
      }

      if (capped < quantity) {
        if (cappedByStock) {
          showToast(`موجودی این محصول محدود به ${target.maxQuantity!.toLocaleString("fa-IR")} عدد است`, "error");
        } else {
          showToast(CAP_MESSAGE, "error");
        }
      }

      if (capped <= 0) {
        removeFromCart(id);
        return;
      }

      commit((previous) => previous.map((item) => (item.id === id ? { ...item, quantity: capped } : item)));
    },
    [removeFromCart, showToast, commit]
  );

  const updateCredentials = useCallback(
    (id: string, credentials: NonNullable<CartItem["customFields"]>) => {
      if (isStaging) return;
    saveCredentials(id, credentials);
      commit((previous) => previous.map((item) => (item.id === id ? { ...item, customFields: credentials } : item)));
    },
    [commit]
  );

  const updateItemSnapshot = useCallback(
    (id: string, snapshot: Snapshot) => {
      commit((previous) =>
        previous.map((item) => {
          if (item.id !== id) return item;
          return {
            ...item,
            ...(snapshot.review !== undefined ? { review: snapshot.review ?? undefined } : {}),
            ...(typeof snapshot.price === "number" ? { price: snapshot.price } : {}),
            ...(typeof snapshot.regularPrice === "number" ? { regularPrice: snapshot.regularPrice } : {}),
            ...(snapshot.maxQuantity === null
              ? { maxQuantity: undefined }
              : typeof snapshot.maxQuantity === "number"
                ? { maxQuantity: snapshot.maxQuantity }
                : {}),
          };
        })
      );
    },
    [commit]
  );

  const clearSensitiveCredentials = useCallback(() => {
    if (!isStaging) cartRef.current.forEach((item) => removeCredentials(item.id));
    commit((previous) => previous.map((item) => ({ ...item, customFields: undefined })));
  }, [commit, isStaging]);

  const removePurchased = useCallback((ids: string[]) => {
    const purchased = new Set(ids);
    if (!isStaging) purchased.forEach(id => removeCredentials(id));
    commit(previous => previous.filter(item => !purchased.has(item.id)));
    // Redirects can unmount the provider before the debounced persistence runs.
    persistCart(cartRef.current, isStaging);
  }, [commit, isStaging]);

  const clearCart = useCallback(() => {
    clearSensitiveCredentials();
    commit(() => []);
    try {
      window.localStorage.removeItem(isStaging ? STAGING_CART_STORAGE_KEY : CART_STORAGE_KEY);
    } catch {}
    if (!isStaging) removeClientCookie(CART_COOKIE);
  }, [clearSensitiveCredentials, commit, isStaging]);

  const totalPrice = useMemo(() => payableItems(cart).reduce((sum, item) => sum + item.price * item.quantity, 0), [cart]);
  const totalQuantity = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const value = useMemo<CartContextType>(
    () => ({
      removePurchased,
      cart,
      isReady: isMounted,
      isStaging,
      addToCart,
      removeFromCart,
      updateQuantity,
      updateCredentials,
      updateItemSnapshot,
      clearCart,
      clearSensitiveCredentials,
      totalPrice,
      totalQuantity,
      isCartFull: totalQuantity >= MAX_CART_QUANTITY,
    }),
    [
      removePurchased,
      cart,
      isMounted,
      isStaging,
      addToCart,
      removeFromCart,
      updateQuantity,
      updateCredentials,
      updateItemSnapshot,
      clearCart,
      clearSensitiveCredentials,
      totalPrice,
      totalQuantity,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartProvider");
  return context;
};
