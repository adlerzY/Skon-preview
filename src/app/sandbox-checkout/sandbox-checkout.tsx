"use client";
import { useState } from "react";

type Order = { id: string; status: string; quantity: number; unit_price: string; currency: string; simulated_keys?: string[] };
export default function SandboxCheckout() {
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(action: string, success?: boolean) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/sandbox/order", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "create" ? { action, productId: Number(productId), quantity: Number(quantity) } : { action, id: order?.id, success }),
        cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || result.error || "Sandbox request failed");
      setOrder(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Request failed"); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-xl space-y-4 p-6">
    <h1 className="text-2xl font-bold">Sandbox Checkout</h1>
    <p>Test orders only. No real payment or redeemable keys.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void submit("create"); }}>
      <label className="block">Product / variation ID <input className="border p-2" type="number" min="1" required value={productId} onChange={e => setProductId(e.target.value)} /></label>
      <label className="block">Quantity <input className="border p-2" type="number" min="1" max="10" required value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
      <button className="border p-2" disabled={busy || order?.status === "pending"}>Create test order</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {order && <section className="space-y-3 border p-4">
      <p>Order: {order.id}</p><p>Status: {order.status}</p>
      <p>{order.quantity} × {order.unit_price} {order.currency}</p>
      {order.status === "pending" && <div className="flex flex-wrap gap-2">
        <button className="border p-2" disabled={busy} onClick={() => void submit("pay", true)}>Simulate success</button>
        <button className="border p-2" disabled={busy} onClick={() => void submit("pay", false)}>Simulate failure</button>
        <button className="border p-2" disabled={busy} onClick={() => void submit("status")}>Refresh status</button>
      </div>}
      {order.simulated_keys?.map(key => <p className="break-all" key={key}>{key}</p>)}
    </section>}
  </main>;
}
