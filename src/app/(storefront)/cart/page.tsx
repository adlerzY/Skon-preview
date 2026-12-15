"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Trash2, Globe, Sliders, Loader2, Minus, Plus, ShoppingCart, RefreshCw,
} from "lucide-react";
import { useCart, itemNeedsCredentials } from "@/context/CartContext";
import Button from "@/components/ui/Button";
import { regionLabel } from "@/lib/regions";
import { getClientCookie } from "@/lib/cookies";
import { LOGGED_IN_COOKIE } from "@/lib/auth/constants";
import { consumeLoginHandoff, stashCredentialsForLogin } from "@/lib/secureCartStorage";
import MissingCredentialsForm from "@/components/cart/MissingCredentialsForm";
import OrdersTable from "@/components/account/OrdersTable";
import { useToast } from "@/context/ToastContext";
import PaymentGatewayBadge from "@/components/cart/PaymentGatewayBadge";
import SandboxCheckout from "@/app/sandbox-checkout/sandbox-checkout";

import { payableItems, reviewCart } from "@/lib/cartReview";

export default function CartPage() {
  const { isStaging } = useCart();
  return isStaging ? <SandboxCheckout /> : <ProductionCart />;
}

function ProductionCart() {
  const { cart, removeFromCart, updateQuantity, removePurchased, updateItemSnapshot, updateCredentials, totalQuantity } = useCart();
  const { showToast } = useToast();
  const searchParams = useSearchParams();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [pendingOrders, setPendingOrders] = useState<any[]>([]);
  const handoffConsumedRef = useRef(false);
  const resumeToastShownRef = useRef(false);
  const resumeCheckout = searchParams.get("resumeCheckout") === "1";

  useEffect(() => {
    setIsLoggedIn(getClientCookie(LOGGED_IN_COOKIE) === "1");
  }, []);

  const loadPendingOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/account/orders?status=PENDING", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      const list: any[] = Array.isArray(data?.orders) ? data.orders : [];
      setPendingOrders(
        list.filter((order) => String(order.status).toUpperCase() === "PENDING" && order.retryMode === "pay")
      );
    } catch {}
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      setPendingOrders([]);
      return;
    }

    void loadPendingOrders();

    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setIsRedirecting(false);
      void loadPendingOrders();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void loadPendingOrders();
    };

    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isLoggedIn, loadPendingOrders]);

  useEffect(() => {
    if (handoffConsumedRef.current || cart.length === 0) return;
    handoffConsumedRef.current = true;
    const handoff = consumeLoginHandoff();
    for (const item of cart) {
      const saved = handoff[item.id];
      if (!saved || !itemNeedsCredentials(item)) continue;
      updateCredentials(item.id, { ...item.customFields, ...saved });
    }
  }, [cart, updateCredentials]);

  useEffect(() => {
    if (!resumeCheckout || !cart.length) return;
    const timer = window.setTimeout(() => {
      document.getElementById("cart-checkout")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [resumeCheckout, cart.length]);

  useEffect(() => {
    if (!resumeCheckout || !isLoggedIn || resumeToastShownRef.current) return;
    resumeToastShownRef.current = true;
    showToast("ورود با موفقیت انجام شد؛ می‌توانید پرداخت را ادامه دهید.", "success");
  }, [resumeCheckout, isLoggedIn, showToast]);

  const active = useMemo(() => payableItems(cart), [cart]);
  const itemsNeedingCredentials = useMemo(() => active.filter(itemNeedsCredentials), [active]);

  const { totalOriginalPrice, totalPrice, totalDiscount } = useMemo(() => {
    const original = active.reduce((sum, item) => {
      const regular = Number(item.regularPrice) || Number(item.price) || 0;
      return sum + regular * item.quantity;
    }, 0);
    const current = active.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
    return { totalOriginalPrice: original, totalPrice: current, totalDiscount: Math.max(0, original - current) };
  }, [active]);

  const goToLogin = () => {
    stashCredentialsForLogin(cart);
    window.location.href = "/my-account?returnTo=/cart&resumeCheckout=1";
  };

  const getDeliveryLabel = (method: string) => {
    switch (method) {
      case "direct": return { label: "مستقیم (فست متد)", color: "text-brand-blue bg-brand-blue/10 border-brand-blue/20" };
      case "gift": return { label: "گیفت ۳ روزه", color: "text-brand-zard bg-brand-zard/10 border-brand-zard/20" };
      case "code": return { label: "کد فعال‌سازی", color: "text-brand-sabz bg-brand-sabz/10 border-brand-sabz/20" };
      default: return { label: method, color: "text-brand-m_khonsa bg-brand-surface" };
    }
  };

  const handleRemove = (id: string) => {
    removeFromCart(id);
    showToast("از سبد خرید حذف شد");
  };

  const checkoutPayload = (rows: typeof cart) => rows.map((item) => ({
    productId: item.productId,
    variationId: item.variationId,
    quantity: item.quantity,
    price: item.price,
    deliveryMethod: item.deliveryMethod,
    region: item.region,
    variationName: item.variationName,
    customFields: item.customFields,
  }));

  const revalidateCart = async ({ silent = false }: { silent?: boolean } = {}) => {
    const rows = silent ? active : cart;
    if (!rows.length) return false;
    if (rows.some(itemNeedsCredentials)) {
      showToast("لطفاً اطلاعات ناقص آیتم‌های مشخص‌شده را کامل کنید", "error");
      return false;
    }
    setIsRevalidating(true);
    try {
      const response = await fetch("/api/cart/revalidate", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: checkoutPayload(rows) }),
      });
      const data = await response.json().catch(() => null);

      if (response.status === 401 && ["AUTH_REQUIRED", "SESSION_INVALID", "SESSION_REFRESH_FAILED"].includes(String(data?.code))) {
        setIsLoggedIn(false);
        goToLogin();
        return false;
      }

      const updates = reviewCart(rows, data?.items);
      if (!updates || (!response.ok && response.status !== 409)) {
        showToast(data?.error || "بررسی سبد خرید انجام نشد", "error");
        return false;
      }
      let needsReview = false;
      let reduced = false;
      for (const row of rows) {
        const change = updates.get(row.id)!;
        if (change.review) needsReview = true;
        if (change.price != null && change.price < row.price) reduced = true;
        updateItemSnapshot(row.id, change);
      }
      if (needsReview) showToast("اقلام نیازمند بررسی از مبلغ قابل پرداخت کنار گذاشته شدند.", "warning");
      else if (reduced) showToast("قیمت سبد کاهش یافت. مبلغ جدید را بررسی کنید.", "success");
      else if (!silent) showToast("قیمت و موجودی سبد خرید به‌روز است.", "success");
      return response.ok && !needsReview && !reduced;
    } catch {
      showToast("خطا در ارتباط با سرور هنگام بررسی سبد خرید", "error");
      return false;
    } finally {
      setIsRevalidating(false);
    }
  };

  const handleCheckout = async () => {
    if (!isLoggedIn) {
      goToLogin();
      return;
    }

    if (itemsNeedingCredentials.length > 0) {
      showToast("لطفاً اطلاعات ناقص آیتم‌های مشخص‌شده را قبل از پرداخت تکمیل کنید", "error");
      return;
    }

    setIsCheckingOut(true);
    try {
      const isValid = await revalidateCart({ silent: true });
      if (!isValid) return;

      const checkoutItems = active.map((item) => ({
        price: item.price,
        productId: item.productId,
        variationId: item.variationId,
        quantity: item.quantity,
        deliveryMethod: item.deliveryMethod,
        region: item.region,
        variationName: item.variationName,
        customFields: item.customFields,
      }));
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(checkoutItems)));
      const signature = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const stored = sessionStorage.getItem("btl_checkout_idempotency");
      let idempotencyKey = "";
      if (stored) {
        try {
          const parsed = JSON.parse(stored) as { signature?: string; key?: string };
          if (parsed.signature === signature && parsed.key) idempotencyKey = parsed.key;
        } catch {}
      }
      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID();
        sessionStorage.setItem("btl_checkout_idempotency", JSON.stringify({ signature, key: idempotencyKey }));
      }

      const res = await fetch("/api/checkout/create", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: checkoutItems, idempotencyKey }),
      });
      const data = await res.json().catch(() => null);

      if (res.status === 401 && ["AUTH_REQUIRED", "SESSION_INVALID", "SESSION_REFRESH_FAILED"].includes(String(data?.code))) {
        setIsLoggedIn(false);
        goToLogin();
        return;
      }
      if (!res.ok) {
        if (data?.code === "PRICE_CHANGED") await revalidateCart({ silent: true });
        showToast(data?.error || "خطا در ثبت سفارش", "error");
        return;
      }
      if (typeof data?.redirectUrl !== "string" || !data.redirectUrl) {
        showToast("لینک پرداخت از سرور دریافت نشد", "error");
        return;
      }

      sessionStorage.removeItem("btl_checkout_idempotency");
      setIsRedirecting(true);
      removePurchased(active.map(item => item.id));
      window.location.href = data.redirectUrl;
    } catch {
      showToast("خطا در ارتباط با سرور", "error");
    } finally {
      setIsCheckingOut(false);
    }
  };

  const pendingSection =
    pendingOrders.length > 0 ? (
      <section className="mb-6 flex flex-col gap-3">
        <h2 className="text-sm font-bold text-brand-m_khonsa">سفارش‌های در انتظار پرداخت</h2>
        <OrdersTable orders={pendingOrders} downloadableItems={[]} onOrderChanged={loadPendingOrders} />
      </section>
    ) : null;

  if (isRedirecting) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center gap-4 bg-brand-bg p-6 text-center">
        <Loader2 size={40} className="animate-spin text-brand-blue" />
        <h1 className="text-xl font-bold text-brand-active">در حال انتقال به درگاه پرداخت...</h1>
        <p className="text-sm text-brand-surface_m max-w-xs">سفارش شما ثبت شد. لطفاً صفحه را نبندید.</p>
      </div>
    );
  }

  if (!cart || cart.length === 0) {
    return (
      <div dir="rtl" className="w-full max-w-site mx-auto px-4 md:px-6">
        {pendingSection ? <div className="pt-6 md:pt-8">{pendingSection}</div> : null}
        <div className="min-h-[400px] flex flex-col items-center justify-center gap-4 bg-brand-bg p-6 text-center">
          <ShoppingCart size={46} className="text-brand-blue" />
          <h1 className="text-xl font-bold text-brand-active">سبد خرید شما خالی است!</h1>
          <p className="text-sm text-brand-surface_m max-w-xs">در حال حاضر هیچ محصولی در سبد خرید شما وجود ندارد.</p>
          <Link href="/" className="mt-2 bg-brand-blue text-brand-active px-6 py-3 font-bold text-sm hover:bg-[#0062d1] transition-colors">بازگشت به فروشگاه</Link>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="w-full max-w-site mx-auto px-4 md:px-6 py-6 md:py-8 text-brand-active">
      {pendingSection}

      <div className="flex flex-col gap-2 mb-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl md:text-2xl font-black flex items-center gap-2"><ShoppingCart size={22} /> سبد خرید شما</h1>
          <span className="text-xs md:text-sm text-brand-m_khonsa">{totalQuantity.toLocaleString("fa-IR")} مورد</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-[11px] text-brand-m_khonsa">
          <span>قبل از پرداخت، قیمت و موجودی در سرور دوباره بررسی می‌شود.</span>
          <button type="button" onClick={() => void revalidateCart()} disabled={isCheckingOut || isRevalidating || !isLoggedIn} className="inline-flex items-center gap-1 font-bold text-brand-blue hover:text-white disabled:opacity-40">
            <RefreshCw size={13} className={isRevalidating ? "animate-spin" : ""} /> بررسی مجدد
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 xl:gap-6 items-start">
        <div inert={isRevalidating || isCheckingOut} className="lg:col-span-2 flex flex-col gap-3">
          {cart.map((item) => {
            const delivery = getDeliveryLabel(item.deliveryMethod);
            const needsCreds = itemNeedsCredentials(item);
            const lineTotal = item.price * item.quantity;
            return (
              <div key={item.id} className="bg-brand-surface border border-brand-surface_hover p-3.5 sm:p-4 md:p-5 flex flex-col sm:flex-row gap-4 relative">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 overflow-hidden border border-brand-surface_hover bg-brand-bg flex items-center justify-center">
                    {item.imageUrl ? (
                      <Image src={item.imageUrl} alt={item.name} width={80} height={80} className="w-full h-full object-cover" />
                    ) : (
                      <ShoppingCart size={24} className="text-brand-surface_m" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2 flex-wrap">
                      <h3 className="font-bold text-sm md:text-base text-brand-active leading-6">{item.name}</h3>
                      {item.quantity > 1 && <span className="text-[10px] font-black text-brand-blue bg-brand-blue/10 border border-brand-blue/20 px-2 py-0.5">{item.quantity.toLocaleString("fa-IR")}x</span>}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] md:text-xs">
                      <span className={`px-2.5 py-1 border font-bold ${delivery.color}`}>{delivery.label}</span>
                      {item.region && <span className="text-brand-blue bg-brand-blue/5 px-2.5 py-1 border border-brand-blue/20 font-bold flex items-center gap-1"><Globe size={12} /> {regionLabel(item.region)}</span>}
                      {item.variationName && <span className="text-brand-active bg-brand-bg px-2.5 py-1 border border-brand-surface_hover font-bold flex items-center gap-1"><Sliders size={12} /> {item.variationName}</span>}
                    </div>
                    {item.review && (
                      <div role="status" className="mt-3 space-y-2 border-r-2 border-brand-zard bg-brand-bg p-3 text-xs leading-6 text-brand-surface_m">
                        <p>این کالا در مبلغ قابل پرداخت محاسبه نشده است.</p>
                        {item.review.kind === "price" ? (
                          <>
                            <p>قیمت هر عدد از {item.price.toLocaleString("fa-IR")} به {item.review.price.toLocaleString("fa-IR")} تومان تغییر کرد.</p>
                            <button type="button" className="bg-brand-blue px-3 py-2 font-bold text-white" onClick={() => {
                              const review = item.review;
                              if (review?.kind === "price") updateItemSnapshot(item.id, {
                                price: review.price, regularPrice: review.regularPrice, review: null,
                              });
                            }}>پذیرش قیمت جدید</button>
                          </>
                        ) : (
                          <p>{item.review.kind === "stock" ? "موجودی کافی نیست. تعداد را تغییر دهید و بررسی مجدد را بزنید." : "این گزینه فعلاً در دسترس نیست. بعداً بررسی مجدد را بزنید."}</p>
                        )}
                        {item.productPath && /^\/[a-z]{2}\//.test(item.productPath) && <Link className="mx-3 underline" href={item.productPath}>مشاهده محصول</Link>}
                      </div>
                    )}
                    {item.customFields?.email && <div className="mt-1.5 text-[10px] text-brand-m_khonsa dir-ltr font-mono">📧 {item.customFields.email}</div>}
                    {item.customFields?.battleTag && <div className="mt-1.5 text-[10px] text-brand-m_khonsa dir-ltr font-mono">🎮 {item.customFields.battleTag}</div>}
                    {needsCreds && <div className="mt-3"><MissingCredentialsForm item={item} /></div>}
                  </div>
                </div>

                <div className="flex sm:flex-col justify-between sm:items-end gap-3 sm:min-w-[155px] border-t sm:border-t-0 sm:border-r border-brand-surface_hover pt-3 sm:pt-0 sm:pr-4">
                  <div className="flex items-center gap-2">
                    <button type="button" disabled={item.maxQuantity === 0} onClick={() => updateQuantity(item.id, item.quantity - 1)} className="w-7 h-7 flex items-center justify-center bg-brand-bg border border-brand-surface_hover text-brand-m_khonsa hover:text-white hover:border-brand-surface_m transition-colors" aria-label="کاهش تعداد"><Minus size={13} /></button>
                    <span className="w-6 text-center text-sm font-bold">{item.quantity.toLocaleString("fa-IR")}</span>
                    <button type="button" onClick={() => updateQuantity(item.id, item.quantity + 1)} disabled={typeof item.maxQuantity === "number" && item.quantity >= item.maxQuantity} className="w-7 h-7 flex items-center justify-center bg-brand-bg border border-brand-surface_hover text-brand-m_khonsa hover:text-white hover:border-brand-surface_m transition-colors disabled:opacity-40" aria-label="افزایش تعداد"><Plus size={13} /></button>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="flex items-baseline gap-1 justify-end"><span className="text-lg md:text-xl font-black text-brand-sabz">{lineTotal.toLocaleString("fa-IR")}</span><span className="text-[10px] text-brand-surface_m">تومان</span></div>
                    {item.quantity > 1 && <div className="mt-1 text-[10px] text-brand-m_khonsa">هر عدد: {item.price.toLocaleString("fa-IR")} تومان</div>}
                  </div>
                  <button type="button" onClick={() => handleRemove(item.id)} className="inline-flex items-center gap-1 text-[11px] font-bold text-red-400 hover:text-red-300 self-end"><Trash2 size={14} /> حذف محصول</button>
                </div>
              </div>
            );
          })}
        </div>

        <div id="cart-checkout" className="bg-brand-surface border border-brand-surface_hover p-4 md:p-5 flex flex-col gap-4 lg:sticky lg:top-6">
          <h2 className="font-bold text-sm text-brand-surface_m border-b border-brand-surface_hover pb-3">خلاصه سفارش</h2>
          <div className="flex justify-between items-center text-sm"><span className="text-brand-m_khonsa">قیمت محصولات:</span><span className="font-medium">{totalOriginalPrice.toLocaleString("fa-IR")} تومان</span></div>
          {totalDiscount > 0 && (
            <div className="flex justify-between items-center text-sm">
              <span className="text-brand-m_khonsa">سود شما:</span>
              <span className="text-brand-sabz font-bold">{totalDiscount.toLocaleString("fa-IR")} تومان</span>
            </div>
          )}
          <div className="border-t border-brand-surface_hover" />
          <div className="flex justify-between items-center"><span className="font-bold text-sm">مبلغ قابل پرداخت:</span><div className="flex items-baseline gap-1"><span className="text-2xl font-black text-brand-sabz">{totalPrice.toLocaleString("fa-IR")}</span><span className="text-xs text-brand-surface_m">تومان</span></div></div>
          {active.length < cart.length && (
            <p className="text-xs leading-6 text-brand-surface_m">
              {active.length ? "فقط اقلام تأییدشده پرداخت می‌شوند. بقیه در سبد می‌مانند." : "برای ادامه، اقلام نیازمند بررسی را تعیین تکلیف کنید."}
            </p>
          )}
          <PaymentGatewayBadge />

          {!isLoggedIn && <p className="text-[11px] text-brand-zard bg-brand-zard/10 border border-brand-zard/20 p-2.5">برای پرداخت و ایجاد سفارش باید وارد حساب کاربری شوید. سبد خرید مهمان شما حفظ می‌شود.</p>}
          {itemsNeedingCredentials.length > 0 && <p className="text-[11px] text-brand-zard bg-brand-zard/10 border border-brand-zard/20 p-2.5">{itemsNeedingCredentials.length.toLocaleString("fa-IR")} آیتم نیازمند تکمیل اطلاعات است.</p>}

          <Button variant="primary" onClick={handleCheckout} disabled={isCheckingOut || isRevalidating || !active.length} className="w-full py-4 mt-1 disabled:opacity-60">
            {isRevalidating || isCheckingOut ? <span className="flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" /> {isRevalidating ? "در حال بررسی سبد..." : "در حال ساخت سفارش..."}</span> : isLoggedIn ? "بررسی و ادامه پرداخت" : "ورود و ادامه پرداخت"}
          </Button>
          <div className="text-[10px] leading-5 text-brand-m_khonsa">با ادامه پرداخت، قیمت و موجودی سمت سرور دوباره بررسی می‌شود و مبلغ نهایی از اطلاعات امن فروشگاه محاسبه خواهد شد.</div>
        </div>
      </div>
    </div>
  );
}