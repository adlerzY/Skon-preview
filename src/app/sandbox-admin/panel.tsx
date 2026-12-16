"use client";

import { useEffect, useState, type FormEvent } from "react";
import SandboxSession, { sandboxRequest } from "@/components/sandbox/SandboxSession";

type Snapshot = {
  stock: { product_id: string; available: string; reserved: string; sold: string }[];
  orders: { id: string; status: string }[];
};

function Inventory() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function update(data: Record<string, unknown>) {
    setError("");
    setBusy(true);
    try {
      const response = await sandboxRequest({ ...data, role: "admin" });
      if (!response.ok) throw new Error();
      setSnapshot(await response.json());
    } catch {
      setError("دسترسی یا ارتباط برقرار نشد.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void update({ action: "inventory" }); }, []);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void update({ action: "stock", productId: Number(form.get("productId")), available: Number(form.get("available")) });
  }

  return (
    <main className="space-y-4">
      <h1>مدیریت Sandbox</h1>
      <form className="grid gap-3" onSubmit={save}>
        <label>شناسهٔ محصول یا متغیر <input required name="productId" type="number" min="1" /></label>
        <label>موجودی مجازی <input required name="available" type="number" min="0" max="100000" /></label>
        <button type="submit" disabled={busy}>ذخیرهٔ موجودی مجازی</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <h2>موجودی مجازی</h2>
      <ul>{snapshot?.stock.map((row) => <li key={row.product_id}>{row.product_id} · موجود {row.available} · رزرو {row.reserved} · فروش {row.sold}</li>)}</ul>
      <h2>سفارش‌های آزمایشی اخیر</h2>
      <ul>{snapshot?.orders.map((order) => <li key={order.id}>{order.id} · {order.status}</li>)}</ul>
    </main>
  );
}

export default function SandboxAdmin() {
  return <SandboxSession role="admin"><Inventory /></SandboxSession>;
}
