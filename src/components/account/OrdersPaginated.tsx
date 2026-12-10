"use client";

import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { Loader2, Search } from "lucide-react";
import OrdersTable from "./OrdersTable";
import FilterTabs from "@/components/ui/FilterTabs";
import PaymentResultBanner from "./PaymentResultBanner";
import { orderNeedsPolling } from "@/lib/orderStatus";
import { resolvePaymentBanner } from "@/lib/paymentBanner";

interface PageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}

interface OrdersResponse {
  orders: any[];
  pageInfo: PageInfo;
  downloadableItems: any[];
}

interface OrderFilters {
  status: string;
  search: string;
}

const POLL_MS = 7000;
const SLOW_POLL_MS = 15000;
const FAST_POLL_LIMIT = 12;
const SEARCH_DEBOUNCE_MS = 400;

const STATUS_OPTIONS = [
  { value: "ALL", label: "همه" },
  { value: "PENDING", label: "در انتظار" },
  { value: "PROCESSING", label: "در حال پردازش" },
  { value: "ON_HOLD", label: "در انتظار بررسی" },
  { value: "COMPLETED", label: "تکمیل‌شده" },
  { value: "CANCELLED", label: "لغو‌شده" },
  { value: "REFUNDED", label: "بازگشت وجه" },
  { value: "FAILED", label: "ناموفق" },
];

async function requestOrders(
  status: string,
  search: string,
  after?: string | null,
  signal?: AbortSignal,
): Promise<OrdersResponse> {
  const params = new URLSearchParams({ status });
  if (search) params.set("search", search);
  if (after) params.set("after", after);

  const response = await fetch(`/api/account/orders?${params.toString()}`, {
    cache: "no-store",
    signal,
  });
  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw new Error(data?.error || "orders_request_failed");
  }

  return {
    orders: Array.isArray(data.orders) ? data.orders : [],
    pageInfo: data.pageInfo ?? { hasNextPage: false, endCursor: null },
    downloadableItems: Array.isArray(data.downloadableItems) ? data.downloadableItems : [],
  };
}

export default function OrdersPaginated({
  initialOrders,
  initialPageInfo,
  downloadableItems,
  paymentResult,
  paymentOrderId,
}: {
  initialOrders: any[];
  initialPageInfo: PageInfo;
  downloadableItems: any[];
  paymentResult?: string;
  paymentOrderId?: number;
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [pageInfo, setPageInfo] = useState(initialPageInfo);
  const [downloads, setDownloads] = useState(downloadableItems);
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<OrderFilters>({
    status: "ALL",
    search: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const trimmedSearch = search.trim();
  const filtersAreApplied =
    appliedFilters.status === status && appliedFilters.search === trimmedSearch;

  // Active list requests (filter changes, refreshes and pagination) share one owner.
  const ownerAbortRef = useRef<AbortController | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  // Invalidates poll/reload/page requests as soon as a newer list operation starts.
  const generationRef = useRef(0);
  // The filters that actually produced the currently displayed list.
  const appliedFiltersRef = useRef<OrderFilters>({ status: "ALL", search: "" });
  // Latest user-selected filters, updated outside render for async callbacks.
  const desiredFiltersRef = useRef<OrderFilters>({ status: "ALL", search: "" });
  const lastSearchRef = useRef("");
  const extendedRef = useRef(false);
  const pollCountRef = useRef(0);

  useEffect(() => {
    desiredFiltersRef.current = { status, search: trimmedSearch };
  }, [status, trimmedSearch]);

  useEffect(() => () => ownerAbortRef.current?.abort(), []);

  const banner = useMemo(
    () => resolvePaymentBanner(paymentResult, paymentOrderId, orders),
    [paymentResult, paymentOrderId, orders],
  );

  const shouldPoll = useMemo(
    () => Boolean(banner?.polling) || orders.some(orderNeedsPolling),
    [banner, orders],
  );

  const applyFirstPage = useCallback((data: OrdersResponse) => {
    setOrders(data.orders);
    setPageInfo(data.pageInfo);
    setDownloads(data.downloadableItems);
  }, []);

  const loadFirstPage = useCallback(
    async (nextStatus: string, nextSearch: string) => {
      const generation = generationRef.current + 1;
      generationRef.current = generation;

      pollAbortRef.current?.abort();
      pollAbortRef.current = null;
      ownerAbortRef.current?.abort();
      const controller = new AbortController();
      ownerAbortRef.current = controller;

      setIsLoading(true);
      setError("");

      try {
        const data = await requestOrders(
          nextStatus,
          nextSearch,
          null,
          controller.signal,
        );

        if (controller.signal.aborted || generationRef.current !== generation) return;

        const committedFilters = { status: nextStatus, search: nextSearch };
        appliedFiltersRef.current = committedFilters;
        setAppliedFilters(committedFilters);
        extendedRef.current = false;
        pollCountRef.current = 0;
        applyFirstPage(data);
      } catch {
        if (!controller.signal.aborted && generationRef.current === generation) {
          setError("دریافت سفارش‌ها انجام نشد؛ دوباره تلاش کنید");
        }
      } finally {
        if (ownerAbortRef.current === controller) {
          ownerAbortRef.current = null;
        }
        if (!controller.signal.aborted && generationRef.current === generation) {
          setIsLoading(false);
        }
      }
    },
    [applyFirstPage],
  );

  // Search stays debounced; status changes are applied immediately.
  useEffect(() => {
    if (appliedFilters.status === status && appliedFilters.search === trimmedSearch) {
      lastSearchRef.current = trimmedSearch;
      return;
    }

    const delay = trimmedSearch !== lastSearchRef.current ? SEARCH_DEBOUNCE_MS : 0;
    lastSearchRef.current = trimmedSearch;

    const timer = window.setTimeout(() => {
      void loadFirstPage(status, trimmedSearch);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [status, trimmedSearch, appliedFilters.status, appliedFilters.search, loadFirstPage]);

  // Polling never competes with a list-owning request and cannot overwrite a newer result.
  useEffect(() => {
    if (!shouldPoll) return;

    let timer: number | null = null;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = pollCountRef.current < FAST_POLL_LIMIT ? POLL_MS : SLOW_POLL_MS;
      timer = window.setTimeout(() => void poll(), delay);
    };

    const poll = async () => {
      if (cancelled) return;

      const desiredFilters = desiredFiltersRef.current;
      const appliedFilters = appliedFiltersRef.current;
      const hasUnappliedFilters =
        desiredFilters.status !== appliedFilters.status ||
        desiredFilters.search !== appliedFilters.search;

      if (
        ownerAbortRef.current ||
        hasUnappliedFilters ||
        extendedRef.current ||
        document.visibilityState === "hidden"
      ) {
        scheduleNext();
        return;
      }

      const generation = generationRef.current;
      const { status: pollStatus, search: pollSearch } = appliedFiltersRef.current;
      pollCountRef.current += 1;

      const controller = new AbortController();
      pollAbortRef.current = controller;

      try {
        const data = await requestOrders(
          pollStatus,
          pollSearch,
          null,
          controller.signal,
        );

        if (
          !cancelled &&
          !controller.signal.aborted &&
          !ownerAbortRef.current &&
          !extendedRef.current &&
          generationRef.current === generation
        ) {
          applyFirstPage(data);
        }
      } catch {
        // A failed or superseded background poll must not replace visible data.
      } finally {
        if (pollAbortRef.current === controller) {
          pollAbortRef.current = null;
        }
        scheduleNext();
      }
    };

    scheduleNext();

    return () => {
      cancelled = true;
      pollAbortRef.current?.abort();
      pollAbortRef.current = null;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [shouldPoll, applyFirstPage]);

  // Called after order actions; it supersedes stale list/poll requests and refreshes the
  // current selection. If a filter request is already in flight, refresh its latest target.
  const reload = useCallback(async () => {
    const desiredFilters = desiredFiltersRef.current;
    const appliedFilters = appliedFiltersRef.current;
    const hasUnappliedFilters =
      desiredFilters.status !== appliedFilters.status ||
      desiredFilters.search !== appliedFilters.search;
    const filters =
      ownerAbortRef.current || hasUnappliedFilters
        ? { ...desiredFilters }
        : { ...appliedFilters };

    const generation = generationRef.current + 1;
    generationRef.current = generation;

    pollAbortRef.current?.abort();
    pollAbortRef.current = null;
    ownerAbortRef.current?.abort();
    const controller = new AbortController();
    ownerAbortRef.current = controller;

    setIsLoading(true);
    setError("");

    try {
      const data = await requestOrders(filters.status, filters.search, null, controller.signal);

      if (controller.signal.aborted || generationRef.current !== generation) return;

      appliedFiltersRef.current = filters;
      setAppliedFilters(filters);
      extendedRef.current = false;
      pollCountRef.current = 0;
      applyFirstPage(data);
    } catch {
      if (!controller.signal.aborted && generationRef.current === generation) {
        setError("بروزرسانی سفارش‌ها انجام نشد؛ دوباره تلاش کنید");
      }
    } finally {
      if (ownerAbortRef.current === controller) {
        ownerAbortRef.current = null;
      }
      if (!controller.signal.aborted && generationRef.current === generation) {
        setIsLoading(false);
      }
    }
  }, [applyFirstPage]);

  const handleLoadMore = useCallback(async () => {
    if (
      !pageInfo.endCursor ||
      isLoading ||
      !filtersAreApplied ||
      ownerAbortRef.current
    ) {
      return;
    }

    const filters = { ...appliedFiltersRef.current };
    const cursor = pageInfo.endCursor;
    const generation = generationRef.current + 1;
    generationRef.current = generation;

    pollAbortRef.current?.abort();
    pollAbortRef.current = null;
    ownerAbortRef.current?.abort();
    const controller = new AbortController();
    ownerAbortRef.current = controller;

    setIsLoading(true);
    setError("");

    try {
      const data = await requestOrders(
        filters.status,
        filters.search,
        cursor,
        controller.signal,
      );

      if (controller.signal.aborted || generationRef.current !== generation) return;

      setOrders((previous) => [...previous, ...data.orders]);
      setPageInfo(data.pageInfo);
      extendedRef.current = true;
    } catch {
      if (!controller.signal.aborted && generationRef.current === generation) {
        setError("دریافت سفارش‌های بیشتر انجام نشد؛ دوباره تلاش کنید");
      }
    } finally {
      if (ownerAbortRef.current === controller) {
        ownerAbortRef.current = null;
      }
      if (!controller.signal.aborted && generationRef.current === generation) {
        setIsLoading(false);
      }
    }
  }, [pageInfo.endCursor, isLoading, filtersAreApplied]);

  const searching = trimmedSearch.length > 0;

  return (
    <div className="flex flex-col gap-3">
      {banner && <PaymentResultBanner result={banner.result} orderId={paymentOrderId} />}

      <div className="relative">
        <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-surface_m" />
        <input
          type="text"
          inputMode="numeric"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="جستجو بر اساس شماره سفارش..."
          className="w-full bg-brand-surface border border-brand-surface_hover pr-9 pl-3 py-2.5 text-sm text-brand-active focus:outline-none focus:border-brand-blue transition-colors"
        />
        {isLoading && <Loader2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 animate-spin text-brand-blue" />}
      </div>

      <FilterTabs options={STATUS_OPTIONS} value={status} onChange={setStatus} />

      {error && (
        <p className="text-xs text-red-500 font-medium bg-red-500/10 border border-red-500/20 p-3">{error}</p>
      )}

      {isLoading && orders.length === 0 ? (
        <div className="flex items-center justify-center py-10 text-brand-m_khonsa gap-2 text-sm">
          <Loader2 size={16} className="animate-spin" /> در حال بارگذاری...
        </div>
      ) : !isLoading && orders.length === 0 && searching ? (
        <div className="bg-brand-surface border border-brand-surface_hover p-10 text-center text-brand-m_khonsa">
          سفارشی با این شماره پیدا نشد.
        </div>
      ) : (
        <div className={isLoading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <OrdersTable orders={orders} downloadableItems={downloads} onOrderChanged={reload} />
        </div>
      )}

      {pageInfo.hasNextPage && (
        <button
          type="button"
          onClick={handleLoadMore}
          disabled={isLoading || !filtersAreApplied}
          className="self-center mt-2 bg-brand-surface hover:bg-brand-surface_hover border border-brand-surface_hover text-brand-m_khonsa hover:text-white text-sm font-bold px-6 py-2.5 transition-colors disabled:opacity-60 flex items-center gap-2"
        >
          {isLoading && <Loader2 size={14} className="animate-spin" />}
          بارگذاری سفارش‌های بیشتر
        </button>
      )}
    </div>
  );
}
