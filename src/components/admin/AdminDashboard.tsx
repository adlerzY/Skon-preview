"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ClipboardList,
  KeyRound,
  LifeBuoy,
  Package,
  ShoppingCart,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useAdminContext } from "./AdminContext";
import { AdminBadge, AdminCard, AdminEmpty, AdminFieldRow, AdminPage, AdminRefreshButton, AdminSectionHeader } from "./AdminUi";
import { AdminErrorBanner } from "./AdminListParts";
import { faDate, faDateTime, faNumber } from "./format";

type DashboardData = {
  summary: {
    openTicketsCount: number;
    pendingReviewsCount: number;
    processingOrdersCount: number;
  };
  pricingHealth?: {
    status?: string;
    apiConfigured?: boolean;
    apiHealthy?: boolean;
    apiStatus?: string;
    fallbackActive?: boolean;
    availableRates?: number;
    checkedAt?: number;
  } | null;
  tickets: Array<{
    id: string;
    databaseId: number;
    title: string;
    date?: string;
    linkedOrderId?: number | null;
    customerName?: string | null;
  }>;
};

type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

const PRICING_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  healthy: { label: "سالم", tone: "success" },
  partial: { label: "نیمه‌فعال", tone: "warning" },
  fallback: { label: "حالت جایگزین فعال", tone: "warning" },
  manual: { label: "تنظیم دستی", tone: "neutral" },
  failed: { label: "ناموفق", tone: "danger" },
};

const API_STATUS_LABELS: Record<string, string> = {
  not_tested: "هنوز بررسی نشده",
  healthy: "سالم",
  success: "موفق",
  partial_success: "موفقیت ناقص",
  deviation_rejected: "رد شده توسط محافظ نوسان",
  missing_credentials: "کلید سرویس تنظیم نشده",
  connection_failed: "خطای اتصال",
  transport_error: "خطای ارتباطی",
  invalid_json: "پاسخ نامعتبر",
  invalid_response: "پاسخ نامعتبر",
};

const MAX_VISIBLE_TICKETS = 5;
const STALE_AFTER_MS = 60_000;
const ENTER = "animate-in fade-in slide-in-from-bottom-2 duration-300 fill-mode-both motion-reduce:animate-none";

function apiStatusText(value?: string): string {
  const key = String(value ?? "").trim();
  if (!key) return "—";
  return API_STATUS_LABELS[key] ?? key;
}

function QueueTile({
  href,
  label,
  value,
  icon: Icon,
  index,
}: {
  href: string;
  label: string;
  value: number;
  icon: LucideIcon;
  index: number;
}) {
  const attention = value > 0;
  return (
    <Link
      href={href}
      prefetch={false}
      style={{ animationDelay: `${index * 50}ms` }}
      className={`group flex items-center gap-4 border border-brand-surface_hover border-r-2 bg-brand-surface px-4 py-4 transition-colors hover:bg-brand-surface_hover/40 ${ENTER} ${attention ? "border-r-brand-zard" : "border-r-brand-sabz"}`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center ${attention ? "bg-brand-zard/10 text-brand-zard" : "bg-brand-sabz/10 text-brand-sabz"}`}
      >
        <Icon size={20} strokeWidth={1.8} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[13px] text-brand-m_khonsa">{label}</span>
        <span className={`text-[24px] font-semibold leading-8 tabular-nums ${attention ? "text-brand-zard" : "text-brand-active"}`}>
          {faNumber(value)}
        </span>
      </span>
      <ChevronLeft size={18} className="shrink-0 text-brand-surface_m transition-transform group-hover:-translate-x-1" />
    </Link>
  );
}

function Shortcut({ href, label, icon: Icon, index }: { href: string; label: string; icon: LucideIcon; index: number }) {
  return (
    <Link
      href={href}
      prefetch={false}
      style={{ animationDelay: `${150 + index * 35}ms` }}
      className={`flex min-h-[56px] items-center gap-3 border border-brand-surface_hover bg-brand-surface px-3 text-[13px] text-brand-m_khonsa transition-colors hover:border-brand-blue/50 hover:text-brand-white ${ENTER}`}
    >
      <Icon size={18} strokeWidth={1.8} className="shrink-0 text-brand-blue" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

export default function AdminDashboard({ initial }: { initial: DashboardData }) {
  const { user, permissions } = useAdminContext();
  const [data, setData] = useState(initial);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [today, setToday] = useState("");
  const busyRef = useRef(false);
  // زمان آخرین دریافت داده؛ مقدار واقعی هنگام mount (در Effect) ثبت می‌شود تا Render خالص بماند.
  const lastRef = useRef(0);

  const hasTickets = permissions.includes("tickets.read");
  const hasReviews = permissions.includes("reviews.moderate");
  const hasOrders = permissions.includes("orders.read");

  const refreshDashboard = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setRefreshing(true);
    setRefreshError(false);
    try {
      const response = await fetch("/api/admin/dashboard", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) throw new Error("dashboard_failed");
      const result = await response.json();
      setData({
        summary: {
          openTicketsCount: Number(result?.summary?.openTicketsCount ?? 0),
          pendingReviewsCount: Number(result?.summary?.pendingReviewsCount ?? 0),
          processingOrdersCount: Number(result?.summary?.processingOrdersCount ?? 0),
        },
        pricingHealth: result?.pricingHealth ?? null,
        tickets: Array.isArray(result?.tickets) ? result.tickets : [],
      });
      lastRef.current = Date.now();
    } catch {
      setRefreshError(true);
    } finally {
      busyRef.current = false;
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    lastRef.current = Date.now();
    setToday(new Date().toLocaleDateString("fa-IR", { weekday: "long", year: "numeric", month: "long", day: "numeric" }));
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRef.current > STALE_AFTER_MS) {
        void refreshDashboard();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [refreshDashboard]);

  const queue = [
    hasOrders
      ? { href: "/admin/orders", label: "سفارش‌های در حال پردازش", value: data.summary.processingOrdersCount, icon: ShoppingCart }
      : null,
    hasTickets ? { href: "/admin/tickets", label: "تیکت‌های باز", value: data.summary.openTicketsCount, icon: LifeBuoy } : null,
    hasReviews
      ? { href: "/admin/reviews", label: "دیدگاه‌های در انتظار بررسی", value: data.summary.pendingReviewsCount, icon: ClipboardList }
      : null,
  ].filter((item): item is { href: string; label: string; value: number; icon: LucideIcon } => item !== null);

  const shortcuts = [
    { href: "/admin/orders", label: "سفارش‌ها", icon: ShoppingCart, ok: hasOrders },
    { href: "/admin/products", label: "محصولات", icon: Package, ok: permissions.includes("products.read") },
    { href: "/admin/cdkeys", label: "کدهای فعال‌سازی", icon: KeyRound, ok: permissions.includes("cdkeys.read") },
    { href: "/admin/users", label: "کاربران", icon: Users, ok: permissions.includes("users.read") },
    { href: "/admin/tickets", label: "تیکت‌ها", icon: LifeBuoy, ok: hasTickets },
    { href: "/admin/reviews", label: "دیدگاه‌ها", icon: ClipboardList, ok: hasReviews },
  ].filter((item) => item.ok);

  const pendingTotal = queue.reduce((sum, item) => sum + item.value, 0);
  const pricing = data.pricingHealth;
  const pricingStatus = PRICING_STATUS[pricing?.status ?? "failed"] ?? { label: "نامشخص", tone: "neutral" as BadgeTone };
  const visibleTickets = data.tickets.slice(0, MAX_VISIBLE_TICKETS);
  const hasSecondRow = hasTickets || Boolean(pricing);
  const firstName = (user?.name || "مدیر").split(" ")[0];

  return (
    <AdminPage>
      <div className="mb-5 flex flex-col gap-3 border-b border-brand-surface_hover pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="h-4 text-[12px] text-brand-surface_m">{today}</div>
          <h1 className="mt-1 text-[22px] font-semibold leading-8 text-brand-active">خوش آمدی {firstName}</h1>
          {queue.length > 0 ? (
            <div className="mt-1 flex items-center gap-2 text-[13px]">
              <span className={`h-2 w-2 rounded-full ${pendingTotal > 0 ? "bg-brand-zard" : "bg-brand-sabz"}`} />
              <span className={pendingTotal > 0 ? "text-brand-zard" : "text-brand-sabz"}>
                {pendingTotal > 0 ? `${faNumber(pendingTotal)} مورد منتظر اقدام است` : "کار معوقی وجود ندارد"}
              </span>
            </div>
          ) : null}
        </div>
        <div className="flex w-full shrink-0 sm:w-auto">
          <AdminRefreshButton onClick={() => void refreshDashboard()} loading={refreshing} />
        </div>
      </div>

      {refreshError ? (
        <AdminErrorBanner message="بروزرسانی انجام نشد؛ اطلاعات قبلی نمایش داده می‌شود." onRetry={() => void refreshDashboard()} />
      ) : null}

      <div className={`space-y-4 transition-opacity duration-200 ${refreshing ? "opacity-60" : ""}`}>
        {queue.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {queue.map((item, index) => (
              <QueueTile key={item.href} href={item.href} label={item.label} value={item.value} icon={item.icon} index={index} />
            ))}
          </div>
        ) : null}

        {shortcuts.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {shortcuts.map((item, index) => (
              <Shortcut key={item.href} href={item.href} label={item.label} icon={item.icon} index={index} />
            ))}
          </div>
        ) : null}

        {hasSecondRow ? (
          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            {hasTickets ? (
              <AdminCard className="overflow-hidden">
                <AdminSectionHeader
                  title="تیکت‌های اخیر"
                  description="قدیمی‌ترین تیکت‌های بازِ منتظر پاسخ"
                  action={
                    <Link href="/admin/tickets" prefetch={false} className="text-[13px] text-brand-blue transition-colors hover:text-brand-active">
                      همهٔ تیکت‌ها
                    </Link>
                  }
                />
                {visibleTickets.length === 0 ? (
                  <AdminEmpty title="تیکت بازی برای نمایش وجود ندارد." />
                ) : (
                  <div>
                    {visibleTickets.map((ticket) => (
                      <Link
                        key={ticket.id}
                        href={`/admin/tickets/${ticket.databaseId}`}
                        prefetch={false}
                        className="group flex items-center justify-between gap-3 border-b border-brand-surface_hover px-4 py-3 transition-colors last:border-b-0 hover:bg-brand-surface_hover/40"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] text-brand-active">{ticket.title}</span>
                          <span className="mt-0.5 block truncate text-[12px] text-brand-m_khonsa">
                            {ticket.customerName || `تیکت ${faNumber(ticket.databaseId)}`}
                            {ticket.linkedOrderId ? ` · سفارش ${faNumber(ticket.linkedOrderId)}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-[12px] text-brand-surface_m">{faDate(ticket.date)}</span>
                        <ChevronLeft size={15} className="shrink-0 text-brand-surface_m transition-transform group-hover:-translate-x-1" />
                      </Link>
                    ))}
                  </div>
                )}
              </AdminCard>
            ) : null}

            {pricing ? (
              <AdminCard className="h-fit overflow-hidden">
                <AdminSectionHeader title="موتور قیمت‌گذاری" action={<AdminBadge tone={pricingStatus.tone}>{pricingStatus.label}</AdminBadge>} />
                <details className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[13px] text-brand-m_khonsa transition-colors hover:text-brand-active marker:content-none [&::-webkit-details-marker]:hidden">
                    <span>نرخ‌های آماده: {faNumber(Math.min(3, Number(pricing.availableRates ?? 0)))} از ۴</span>
                    <span className="flex items-center gap-1.5 text-brand-surface_m">
                      جزئیات
                      <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
                    </span>
                  </summary>
                  <div className="border-t border-brand-surface_hover px-4 py-1">
                    <AdminFieldRow
                      label="اتصال سرویس"
                      value={pricing.apiConfigured ? (pricing.apiHealthy ? "متصل" : "قطع") : "تنظیم دستی"}
                      ltr={false}
                    />
                    <AdminFieldRow label="حالت جایگزین" value={pricing.fallbackActive ? "فعال" : "غیرفعال"} ltr={false} />
                    <AdminFieldRow label="نتیجهٔ آخرین بررسی" value={apiStatusText(pricing.apiStatus)} ltr={false} />
                    <AdminFieldRow
                      label="زمان آخرین بررسی"
                      value={pricing.checkedAt ? faDateTime(new Date(Number(pricing.checkedAt) * 1000).toISOString()) : "—"}
                      ltr={false}
                    />
                  </div>
                </details>
              </AdminCard>
            ) : null}
          </div>
        ) : null}

        {queue.length === 0 && !hasSecondRow ? <AdminEmpty title="برای نمایش اطلاعات پیشخوان مجوز لازم را ندارید." /> : null}
      </div>
    </AdminPage>
  );
}
