"use client";

import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { Loader2, Search } from "lucide-react";
import OrdersTable from "./OrdersTable";
import FilterTabs from "@/components/ui/FilterTabs";
import PaymentResultBanner from "./PaymentResultBanner";
import { appendOrders, nextPollId, mergeOrderStatus, orderNeedsPolling, waitingForCode } from "@/lib/orderStatus";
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
  returnedId?: number,
): Promise<OrdersResponse> {
  const params = new URLSearchParams({ status });
  if (returnedId && !search && !after && status === "ALL") params.set("returnedId", String(returnedId));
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
  const pollCountRef = useRef(0);

  useEffect(() => {
    desiredFiltersRef.current = { status, search: trimmedSearch };
  }, [status, trimmedSearch]);

  useEffect(() => () => ownerAbortRef.current?.abort(), []);

  const banner = useMemo(
    () => resolvePaymentBanner(paymentResult, paymentOrderId, orders),
    [paymentResult, paymentOrderId, orders],
  );

  const pollIds = useMemo(() => orders
    .filter(order => orderNeedsPolling(order) || (banner?.polling && order.databaseId === paymentOrderId))
    .map(order => Number(order.databaseId))
    .sort((a, b) => Number(b === paymentOrderId) - Number(a === paymentOrderId))
    .join(","), [orders, paymentOrderId, banner?.polling]);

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
          paymentOrderId,
        );

        if (controller.signal.aborted || generationRef.current !== generation) return;

        const committedFilters = { status: nextStatus, search: nextSearch };
        appliedFiltersRef.current = committedFilters;
        setAppliedFilters(committedFilters);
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
    [applyFirstPage, paymentOrderId],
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

  // Update just the pending rows, including those loaded via pagination.
  useEffect(() => {
    if (!pollIds) return;
    const ids = pollIds.split(",").map(Number);
    let timer: number | undefined;
    let cancelled = false;
    let cursor = 0;
    let busy = false;

    const schedule = () => {
      if (cancelled || document.hidden) return;
      const count = pollCountRef.current;
      timer = window.setTimeout(poll, count < 4 ? 2000 : count < 12 ? 7000 : 15000);
    };
    async function poll() {
      if (cancelled || busy || document.hidden) return;
      if (ownerAbortRef.current) return schedule();
      busy = true;
      const generation = generationRef.current;
      const id = nextPollId(ids, paymentOrderId, cursor++);
      const controller = new AbortController();
      pollAbortRef.current = controller;
      pollCountRef.current++;
      try {
        const response = await fetch(`/api/account/orders?orderId=${id}`, {
          cache: "no-store", signal: controller.signal,
        });
        if (response.status === 401) {
          cancelled = true;
          return;
        }
        if (!response.ok) return;
        const { order } = await response.json();
        if (cancelled || controller.signal.aborted || generationRef.current !== generation ||
            order?.databaseId !== id || !Array.isArray(order.lineItems?.nodes)) return;
        const filter = appliedFiltersRef.current.status;
        setOrders(previous => previous.flatMap(row => {
          if (row.databaseId !== id) return [row];
          if (filter !== "ALL" && order.status !== filter) return [];
          return [mergeOrderStatus(row, order)];
        }));
      } catch {
        // Keep the last known state during transient failures.
      } finally {
        if (pollAbortRef.current === controller) pollAbortRef.current = null;
        busy = false;
        schedule();
      }
    }
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (!document.hidden) void poll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearTimeout(timer);
      pollAbortRef.current?.abort();
      pollAbortRef.current = null;
    };
  }, [pollIds, paymentOrderId]);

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
      const data = await requestOrders(filters.status, filters.search, null, controller.signal, paymentOrderId);

      if (controller.signal.aborted || generationRef.current !== generation) return;

      appliedFiltersRef.current = filters;
      setAppliedFilters(filters);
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
  }, [applyFirstPage, paymentOrderId]);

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

      setOrders((previous) => appendOrders(previous, data.orders));
      setPageInfo(data.pageInfo);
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
      {banner && <PaymentResultBanner result={banner.result} orderId={paymentOrderId} waiting={orders.some(order => order.databaseId === paymentOrderId && waitingForCode(order))} />}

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
          <OrdersTable highlightedOrderId={paymentOrderId} orders={orders} downloadableItems={downloads} onOrderChanged={reload} />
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
