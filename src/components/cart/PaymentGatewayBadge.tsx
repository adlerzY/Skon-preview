"use client";

import { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { GATEWAY_IMAGES } from "@/lib/paymentGateways";

interface Gateway {
  id: string;
  label: string;
  isDefault: boolean;
}

export default function PaymentGatewayBadge() {
  const [gateway, setGateway] = useState<Gateway | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/payment/gateways", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const list: Gateway[] = Array.isArray(data?.gateways) ? data.gateways : [];
        setGateway(list.find((g) => g.isDefault) ?? list[0] ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoaded(true);
      });
    return () => controller.abort();
  }, []);

  if (loaded && !gateway) return null;

  const image = gateway ? GATEWAY_IMAGES[gateway.id] : "";

  return (
    <div className="flex items-center justify-between gap-3 border border-brand-surface_hover bg-brand-bg p-3">
      <span className="text-xs text-brand-m_khonsa">درگاه پرداخت</span>
      {gateway ? (
        <span className="flex items-center gap-2 text-sm font-bold text-white">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden border border-brand-surface_hover bg-brand-bg">
            {image ? (
              <img src={image} alt={gateway.label} className="h-full w-full object-contain p-1" />
            ) : (
              <CreditCard size={16} className="text-brand-surface_m" />
            )}
          </span>
          {gateway.label}
        </span>
      ) : (
        <span className="h-8 w-28 animate-pulse bg-white/5" />
      )}
    </div>
  );
}