"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { useCart } from "@/context/CartContext";
import SandboxSession, { sandboxRequest } from "@/components/sandbox/SandboxSession";

type CartLine = { productId: number; variationId?: number; quantity: number; deliveryMethod: string; region?: string };
type Attempt = { id: string; items: CartLine[] };
type Order = {
  id: string;
  status: "pending" | "completed" | "failed" | "expired";
  currency: string;
  items: { name: string; unitPrice: string; method: string; quantity: number }[];
  simulated_keys: string[];
};

const STORAGE_KEY = "a2b_sandbox_checkout_v2";
const statusLabels = {
  pending: "در انتظار پرداخت آزمایشی",
  completed: "پرداخت آزمایشی موفق",
  failed: "پرداخت آزمایشی ناموفق",
  expired: "رزرو منقضی شده است",
};
const deliveryLabels: Record<string, string> = { code: "کد", direct: "مستقیم", gift: "گیفت" };

function remember(attempt: Attempt | null) {
  try {
    if (attempt) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(attempt));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Checkout remains usable when the browser disables storage.
  }
}

export default function SandboxCheckout() {
  return <SandboxSession role="customer"><Checkout /></SandboxSession>;
}

function Checkout() {
  const { cart, isReady, updateQuantity, removeFromCart } = useCart();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const [orders, setOrders] = useState<{ id: string; status: keyof typeof statusLabels }[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
      if (typeof saved?.id === "string" && Array.isArray(saved.items)) setAttempt(saved);
    } catch {}
  }, []);

  function restart() {
    remember(null);
    setAttempt(null);
    setOrder(null);
    setError("");
  }

  async function submit(action: "create" | "pay" | "status", success?: boolean) {
    if (inFlight.current) return;
    let current = attempt;
    if (!current) {
      if (action !== "create" || !cart.length || !isReady) return;
      current = {
        id: crypto.randomUUID(),
        items: cart.map(({ productId, variationId, quantity, deliveryMethod, region }) => ({
          productId, variationId, quantity, deliveryMethod, region,
        })),
      };
      remember(current);
      setAttempt(current);
    }

    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const { id, items } = current;
      const response = await sandboxRequest({ action, id, items: action === "create" ? items : undefined, success });
      if ([400, 404, 409, 422].includes(response.status)) {
        if (response.status === 404 || action === "create") restart();
        setError(response.status === 404
          ? "سفارش در این نشست پیدا نشد."
          : "قیمت، روش تحویل یا موجودی سبد را بررسی کنید و دوباره تلاش کنید.");
        return;
      }
      if (!response.ok) {
        setError(response.status === 429
          ? "Sandbox مشغول است. کمی بعد دوباره تلاش کنید."
          : "ارتباط با Sandbox برقرار نشد. دوباره تلاش کنید.");
        return;
      }
      const result: Order = await response.json();
      setOrder(result);
    } catch {
      setError("نتیجه دریافت نشد. وضعیت همین سفارش را دوباره بررسی کنید.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8">
      <h1 className="text-2xl font-bold">سبد خرید آزمایشی</h1>
      <p className="text-sm text-brand-text-secondary">پرداخت شبیه‌سازی می‌شود و کدهای آزمایشی قابل استفاده نیستند.</p>
      {!attempt && isReady && !cart.length && <Link href="/">بازگشت به فروشگاه</Link>}
      {!attempt && cart.length > 0 && (
        <>
          <ul className="divide-y divide-brand-surface_hover border border-brand-surface_hover">
            {cart.map((item) => (
              <li className="flex flex-wrap items-center justify-between gap-3 p-4" key={item.id}>
                <span>{item.name} · {deliveryLabels[item.deliveryMethod]} {item.variationName}</span>
                <div className="flex items-center gap-3">
                  <label>
                    تعداد{" "}
                    <input type="number" min={1} max={item.maxQuantity ?? 10} value={item.quantity}
                      onChange={(event) => {
                        const quantity = event.currentTarget.valueAsNumber;
                        if (Number.isInteger(quantity) && quantity > 0) updateQuantity(item.id, quantity);
                      }}
                      className="w-16 border border-brand-surface_hover bg-brand-surface px-2 py-1" />
                  </label>
                  <button type="button" onClick={() => removeFromCart(item.id)}>حذف</button>
                </div>
              </li>
            ))}
          </ul>
          <Button variant="primary" disabled={busy || !isReady} onClick={() => void submit("create")}>مرور سفارش آزمایشی</Button>
        </>
      )}
      <button type="button" disabled={busy} onClick={async () => {
        try {
          const response = await sandboxRequest({ action: "orders" });
          if (!response.ok) throw new Error();
          setOrders((await response.json()).orders);
          setError("");
        } catch { setError("فهرست سفارش‌ها در دسترس نیست."); }
      }}>سفارش‌های آزمایشی من</button>
      <ul>{orders.map((previous) => (
        <li key={previous.id}>
          <button type="button" disabled={busy} onClick={() => {
            const selected = { id: previous.id, items: [] };
            remember(selected);
            setOrder(null);
            setAttempt(selected);
          }}>{previous.id} · {statusLabels[previous.status]}</button>
        </li>
      ))}</ul>
      {error && <p role="alert">{error}</p>}
      {attempt && !order && (
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" disabled={busy} onClick={() => void submit("status")}>بررسی وضعیت سفارش</Button>
          {attempt.items.length > 0 && <Button variant="primary" disabled={busy} onClick={() => void submit("create")}>تلاش مجدد برای ثبت</Button>}
        </div>
      )}
      {order && (
        <section className="space-y-4 border border-brand-surface_hover p-4">
          <p aria-live="polite">{statusLabels[order.status]}</p>
          <p dir="ltr" className="break-all text-start text-sm">{order.id}</p>
          <ul>
            {order.items.map((item, index) => (
              <li key={index}>{item.name} · {deliveryLabels[item.method]} · {item.quantity} × {item.unitPrice} {order.currency}</li>
            ))}
          </ul>
          {order.status === "pending" ? (
            <div className="flex flex-wrap gap-3">
              <Button variant="primary" disabled={busy} onClick={() => void submit("pay", true)}>شبیه‌سازی پرداخت موفق</Button>
              <Button variant="primary" disabled={busy} onClick={() => void submit("pay", false)}>شبیه‌سازی پرداخت ناموفق</Button>
              <button type="button" disabled={busy} onClick={() => void submit("status")}>به‌روزرسانی وضعیت</button>
            </div>
          ) : <Button variant="primary" onClick={restart}>بازگشت به سبد</Button>}
          {order.simulated_keys.map((key) => <p className="break-all" dir="ltr" key={key}>{key}</p>)}
        </section>
      )}
    </main>
  );
}
