"use client";

import {
  Banknote,
  BarChart3,
  CreditCard,
  Crown,
  FileSpreadsheet,
  FileText,
  Receipt,
  Search,
  Smartphone,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import type {
  ReportOrderItem,
  ReportTransaction,
} from "@/lib/reports/queries";
import {
  createTransactionsCsv,
  createTransactionsWorkbook,
  getTransactionExportFilename,
} from "@/lib/reports/transaction-export";
import { createClient } from "@/lib/supabase/browser";

type PeriodFilter = "today" | "week" | "month" | "year" | "all";
type ViewTab = "analytics" | "transactions" | "all";
type MethodFilter = "all" | "cash" | "card" | "gcash";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

const compactPesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 1,
});

const periodLabels: Record<PeriodFilter, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  year: "This year",
  all: "All time",
};

const methodMeta = {
  cash: {
    label: "Cash",
    color: "#15803D",
    soft: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-600",
  },
  card: {
    label: "Card",
    color: "#D97706",
    soft: "bg-amber-50 text-amber-900 border-amber-200",
    dot: "bg-amber-500",
  },
  gcash: {
    label: "GCash",
    color: "#0284C7",
    soft: "bg-sky-50 text-sky-900 border-sky-200",
    dot: "bg-sky-500",
  },
} as const;

function isInPeriod(isoDate: string, period: PeriodFilter): boolean {
  if (period === "all") {
    return true;
  }

  const date = new Date(isoDate);
  const now = new Date();

  if (period === "today") {
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );
  }

  if (period === "week") {
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay();
    startOfWeek.setDate(startOfWeek.getDate() - day);
    startOfWeek.setHours(0, 0, 0, 0);
    return date >= startOfWeek;
  }

  if (period === "month") {
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth()
    );
  }

  return date.getFullYear() === now.getFullYear();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function AnimatedNumber({
  value,
  currency = false,
}: {
  value: number;
  currency?: boolean;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = value;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;

    if (prefersReduced || from === to) {
      rafId = window.requestAnimationFrame(() => setDisplay(to));
      return () => window.cancelAnimationFrame(rafId);
    }

    const start = performance.now();
    const duration = 680;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (to - from) * eased);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <>
      {currency
        ? pesoFormatter.format(display)
        : Math.round(display).toLocaleString("en-PH")}
    </>
  );
}

function formatTableLabel(tableNumber: string) {
  const trimmed = tableNumber.trim();
  return /^table\s+/i.test(trimmed) ? trimmed : `Table ${trimmed}`;
}

export function ReportsDashboard({
  transactions,
  orderItems,
}: {
  transactions: ReportTransaction[];
  orderItems: ReportOrderItem[];
}) {
  const router = useRouter();
  const [period, setPeriod] = useState<PeriodFilter>("month");
  const [view, setView] = useState<ViewTab>("all");
  const [method, setMethod] = useState<MethodFilter>("all");
  const [query, setQuery] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);
  const [hoveredMethod, setHoveredMethod] = useState<
    "cash" | "card" | "gcash" | null
  >(null);

  useEffect(() => {
    const supabase = createClient();
    let timer: number | null = null;
    const scheduleRefresh = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        timer = null;
        router.refresh();
      }, 450);
    };

    const channel = supabase
      .channel("admin-reports-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_items" },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      void supabase.removeChannel(channel);
    };
  }, [router]);

  const normalizedQuery = query.trim().toLowerCase();

  const periodTransactions = useMemo(
    () => transactions.filter((tx) => isInPeriod(tx.recorded_at, period)),
    [transactions, period],
  );

  const filteredTransactions = useMemo(
    () =>
      periodTransactions.filter((tx) => {
        if (method !== "all" && tx.method !== method) {
          return false;
        }
        if (normalizedQuery) {
          const dt = new Date(tx.recorded_at);
          const dateSearch = Number.isNaN(dt.getTime())
            ? ""
            : `${dt.toLocaleDateString()} ${dt.toLocaleTimeString()} ${dt.toISOString().slice(0, 10)}`;
          const haystack =
            `${dateSearch} ${tx.table_number} ${tx.method} ${tx.recorded_by_name} ${tx.order_reference} ${tx.reference_number ?? ""} ${tx.amount_due_snapshot}`.toLowerCase();
          if (!haystack.includes(normalizedQuery)) {
            return false;
          }
        }
        return true;
      }),
    [periodTransactions, method, normalizedQuery],
  );

  const filteredOrderItems = useMemo(
    () => orderItems.filter((item) => isInPeriod(item.created_at, period)),
    [orderItems, period],
  );

  const totalRevenue = filteredTransactions.reduce(
    (sum, tx) => sum + tx.amount_due_snapshot,
    0,
  );
  const cashTotal = periodTransactions
    .filter((tx) => tx.method === "cash")
    .reduce((sum, tx) => sum + tx.amount_due_snapshot, 0);
  const cardTotal = periodTransactions
    .filter((tx) => tx.method === "card")
    .reduce((sum, tx) => sum + tx.amount_due_snapshot, 0);
  const gcashTotal = periodTransactions
    .filter((tx) => tx.method === "gcash")
    .reduce((sum, tx) => sum + tx.amount_due_snapshot, 0);
  const allMethodsTotal = cashTotal + cardTotal + gcashTotal;
  const averageTicket =
    filteredTransactions.length > 0
      ? totalRevenue / filteredTransactions.length
      : 0;
  const totalDishesOrdered = filteredOrderItems.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );

  const topDishes = useMemo(() => {
    const map = new Map<string, { quantity: number; revenue: number }>();
    filteredOrderItems.forEach((item) => {
      const current = map.get(item.item_name_snapshot) ?? {
        quantity: 0,
        revenue: 0,
      };
      current.quantity += item.quantity;
      current.revenue += item.line_subtotal;
      map.set(item.item_name_snapshot, current);
    });
    return Array.from(map.entries())
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [filteredOrderItems]);

  const maxDishRevenue = topDishes[0]?.revenue ?? 1;

  const trendSeries = useMemo(() => {
    const bucketMap = new Map<
      string,
      { key: string; label: string; total: number; count: number; order: number }
    >();

    filteredTransactions.forEach((tx) => {
      const date = new Date(tx.recorded_at);
      if (Number.isNaN(date.getTime())) {
        return;
      }

      let key: string;
      let label: string;
      let order: number;

      if (period === "today") {
        const hour = date.getHours();
        key = `h-${hour}`;
        const suffix = hour >= 12 ? "p" : "a";
        const displayHour = hour % 12 === 0 ? 12 : hour % 12;
        label = `${displayHour}${suffix}`;
        order = hour;
      } else if (period === "year" || period === "all") {
        const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
        key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        label = monthStart.toLocaleDateString("en-PH", {
          month: "short",
          ...(period === "all" ? { year: "2-digit" } : {}),
        });
        order = monthStart.getTime();
      } else {
        const dayStart = new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
        );
        key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        label = dayStart.toLocaleDateString("en-PH", {
          month: "short",
          day: "numeric",
        });
        order = dayStart.getTime();
      }

      const existing = bucketMap.get(key) ?? {
        key,
        label,
        total: 0,
        count: 0,
        order,
      };
      existing.total += tx.amount_due_snapshot;
      existing.count += 1;
      bucketMap.set(key, existing);
    });

    return Array.from(bucketMap.values())
      .sort((a, b) => a.order - b.order)
      .slice(-14);
  }, [filteredTransactions, period]);

  const maxTrendValue = Math.max(
    1,
    ...trendSeries.map((bucket) => bucket.total),
  );
  const peakBucketKey = useMemo(() => {
    if (trendSeries.length === 0) {
      return null;
    }
    return trendSeries.reduce((best, item) =>
      item.total > best.total ? item : best,
    ).key;
  }, [trendSeries]);

  const donutSegments = useMemo(() => {
    const entries: { key: "cash" | "card" | "gcash"; value: number }[] = [
      { key: "cash", value: cashTotal },
      { key: "card", value: cardTotal },
      { key: "gcash", value: gcashTotal },
    ];
    const radius = 56;
    const circumference = 2 * Math.PI * radius;

    return entries.reduce<
      {
        key: "cash" | "card" | "gcash";
        value: number;
        percent: number;
        dashLength: number;
        dashOffset: number;
      }[]
    >((acc, entry) => {
      const ratio = allMethodsTotal > 0 ? entry.value / allMethodsTotal : 0;
      const dashLength = ratio * circumference;
      const previousLength = acc.reduce((sum, seg) => sum + seg.dashLength, 0);
      acc.push({
        key: entry.key,
        value: entry.value,
        percent: Math.round(ratio * 100),
        dashLength,
        dashOffset: -previousLength,
      });
      return acc;
    }, []);
  }, [cashTotal, cardTotal, gcashTotal, allMethodsTotal]);

  const chartKey = `${period}-${method}-${view}`;

  async function exportTransactionsXlsx() {
    setIsExporting(true);
    try {
      const workbook = await createTransactionsWorkbook(filteredTransactions);
      downloadBlob(workbook, getTransactionExportFilename("xlsx"));
    } catch (error) {
      console.error("Transaction workbook export failed.", error);
      await Swal.fire({
        icon: "error",
        title: "Excel export failed",
        text: "The transaction workbook could not be created. Please try again.",
      });
    } finally {
      setIsExporting(false);
    }
  }

  async function exportTransactionsCsv() {
    try {
      const csv = createTransactionsCsv(filteredTransactions);
      downloadBlob(
        new Blob([csv], { type: "text/csv;charset=utf-8;" }),
        getTransactionExportFilename("csv"),
      );
    } catch (error) {
      console.error("Transaction CSV export failed.", error);
      await Swal.fire({
        icon: "error",
        title: "CSV export failed",
        text: "The transaction CSV could not be created. Please try again.",
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* Filter & Controls Toolbar */}
      <section className="rounded-3xl border border-[#EAE6DF] bg-white p-4 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)] sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5" aria-label="Time period filter">
            {(Object.keys(periodLabels) as PeriodFilter[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                  period === key
                    ? "bg-[#1C1917] text-white shadow-sm"
                    : "border border-[#EAE6DF] bg-[#FAF9F6] text-[#57534E] hover:border-[#D97706]/40 hover:text-[#1C1917]"
                }`}
              >
                {periodLabels[key]}
              </button>
            ))}
          </div>

          <div
            className="inline-flex rounded-full border border-[#EAE6DF] bg-[#FAF9F6] p-1"
            aria-label="Report view"
          >
            {(
              [
                { key: "all", label: "All" },
                { key: "analytics", label: "Charts" },
                { key: "transactions", label: "Transactions" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setView(item.key)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${
                  view === item.key
                    ? "bg-[#D97706] text-white shadow-xs"
                    : "text-[#57534E] hover:text-[#1C1917]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE6DF] pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="relative block">
              <Search
                aria-hidden="true"
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#57534E]"
              />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search table, ref, cashier, date..."
                className="h-9 w-64 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] pr-3 pl-9 text-xs text-[#1C1917] outline-none transition focus:border-[#D97706] focus:bg-white focus:ring-2 focus:ring-[#D97706]/20"
              />
            </label>

            <select
              aria-label="Filter by payment method"
              value={method}
              onChange={(event) => setMethod(event.target.value as MethodFilter)}
              className="h-9 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#D97706]"
            >
              <option value="all">All payment methods</option>
              <option value="cash">Cash only</option>
              <option value="card">Card only</option>
              <option value="gcash">GCash only</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportTransactionsXlsx}
              disabled={filteredTransactions.length === 0 || isExporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1B3B2B] px-4 text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#263d32] disabled:opacity-50"
            >
              <FileSpreadsheet aria-hidden="true" size={14} />
              {isExporting ? "Preparing..." : "Export Excel"}
            </button>
            <button
              type="button"
              onClick={exportTransactionsCsv}
              disabled={filteredTransactions.length === 0 || isExporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-white px-4 text-xs font-semibold text-[#1C1917] transition hover:-translate-y-0.5 hover:bg-[#FAF9F6] disabled:opacity-50"
            >
              <FileText aria-hidden="true" size={14} />
              Export CSV
            </button>
          </div>
        </div>
      </section>

      {/* Animated KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="animate-report-pop group relative overflow-hidden rounded-3xl border border-[#EAE6DF] bg-gradient-to-br from-[#1C1917] to-[#292524] p-5 text-white shadow-lg transition hover:-translate-y-0.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-8 -right-8 size-28 rounded-full bg-[#D97706]/25 blur-2xl transition-transform duration-500 group-hover:scale-125"
          />
          <div className="flex items-center justify-between text-white/75">
            <span className="text-[11px] font-semibold tracking-wider uppercase">
              Total revenue
            </span>
            <TrendingUp aria-hidden="true" size={17} className="text-[#F59E0B]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums">
            <AnimatedNumber value={totalRevenue} currency />
          </p>
          <p className="mt-1 text-xs text-white/70">
            <AnimatedNumber value={filteredTransactions.length} /> settled{" "}
            {filteredTransactions.length === 1 ? "session" : "sessions"}
          </p>
        </article>

        <article
          className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_24px_-20px_rgba(28,25,23,0.22)] transition hover:-translate-y-0.5"
          style={{ animationDelay: "60ms" }}
        >
          <div className="flex items-center justify-between text-[#57534E]">
            <span className="text-[11px] font-semibold tracking-wider uppercase">
              Cash
            </span>
            <span className="grid size-8 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <Banknote aria-hidden="true" size={16} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
            <AnimatedNumber value={cashTotal} currency />
          </p>
          <p className="mt-1 text-xs text-[#57534E]">
            {allMethodsTotal > 0
              ? `${Math.round((cashTotal / allMethodsTotal) * 100)}% of period sales`
              : "Counter & server cash"}
          </p>
        </article>

        <article
          className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_24px_-20px_rgba(28,25,23,0.22)] transition hover:-translate-y-0.5"
          style={{ animationDelay: "120ms" }}
        >
          <div className="flex items-center justify-between text-[#57534E]">
            <span className="text-[11px] font-semibold tracking-wider uppercase">
              Card &amp; GCash
            </span>
            <span className="grid size-8 place-items-center rounded-xl bg-sky-50 text-sky-700">
              <CreditCard aria-hidden="true" size={16} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
            <AnimatedNumber value={cardTotal + gcashTotal} currency />
          </p>
          <p className="mt-1 text-xs text-[#57534E]">
            Card {compactPesoFormatter.format(cardTotal)} · GCash{" "}
            {compactPesoFormatter.format(gcashTotal)}
          </p>
        </article>

        <article
          className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_24px_-20px_rgba(28,25,23,0.22)] transition hover:-translate-y-0.5"
          style={{ animationDelay: "180ms" }}
        >
          <div className="flex items-center justify-between text-[#57534E]">
            <span className="text-[11px] font-semibold tracking-wider uppercase">
              Avg bill
            </span>
            <span className="grid size-8 place-items-center rounded-xl bg-amber-50 text-[#D97706]">
              <Receipt aria-hidden="true" size={16} />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
            <AnimatedNumber value={averageTicket} currency />
          </p>
          <p className="mt-1 text-xs text-[#57534E]">
            <AnimatedNumber value={totalDishesOrdered} /> dishes ordered
          </p>
        </article>
      </section>

      {view === "all" || view === "analytics" ? (
        <div className="space-y-5">
          {/* Interactive Animated Charts Grid */}
          <div className="grid gap-5 lg:grid-cols-[1.45fr_0.95fr]">
            {/* Revenue Trend Bar Chart */}
            <section className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#D97706] uppercase">
                    <BarChart3 aria-hidden="true" size={13} />
                    Revenue pulse
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#1C1917]">
                    Sales trend ({periodLabels[period]})
                  </h2>
                </div>
                {peakBucketKey ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-900">
                    <Sparkles aria-hidden="true" size={12} className="text-[#D97706]" />
                    Peak:{" "}
                    {compactPesoFormatter.format(
                      trendSeries.find((b) => b.key === peakBucketKey)?.total ?? 0,
                    )}
                  </span>
                ) : null}
              </div>

              {trendSeries.length > 0 ? (
                <div
                  key={chartKey}
                  className="mt-6 flex h-56 items-end gap-2 border-b border-[#EAE6DF] pb-2 sm:gap-3"
                >
                  {trendSeries.map((bucket, idx) => {
                    const heightPct = Math.max(
                      10,
                      Math.round((bucket.total / maxTrendValue) * 100),
                    );
                    const isPeak = bucket.key === peakBucketKey;
                    const isHovered = hoveredBarKey === bucket.key;

                    return (
                      <div
                        key={bucket.key}
                        onMouseEnter={() => setHoveredBarKey(bucket.key)}
                        onMouseLeave={() => setHoveredBarKey(null)}
                        className="group relative flex h-full flex-1 flex-col items-center justify-end"
                      >
                        {isHovered ? (
                          <div className="pointer-events-none absolute -top-2 z-20 -translate-y-full whitespace-nowrap rounded-xl bg-[#1C1917] px-2.5 py-1.5 text-center text-[11px] text-white shadow-lg">
                            <p className="font-bold">
                              {pesoFormatter.format(bucket.total)}
                            </p>
                            <p className="text-white/70">
                              {bucket.label} · {bucket.count}{" "}
                              {bucket.count === 1 ? "bill" : "bills"}
                            </p>
                          </div>
                        ) : null}

                        <div className="flex w-full flex-1 items-end justify-center">
                          <div
                            style={{
                              height: `${heightPct}%`,
                              animationDelay: `${idx * 45}ms`,
                            }}
                            className={`animate-report-bar w-full max-w-[44px] rounded-t-xl transition-all duration-200 ${
                              isPeak
                                ? "bg-gradient-to-t from-[#B45309] via-[#D97706] to-[#FBBF24] shadow-[0_8px_20px_-6px_rgba(217,119,6,0.55)]"
                                : "bg-gradient-to-t from-[#263d32] to-[#4f7a65] group-hover:from-[#D97706] group-hover:to-[#F59E0B]"
                            }`}
                          />
                        </div>
                        <span className="mt-2 truncate text-[10px] font-medium text-[#57534E]">
                          {bucket.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-6 grid h-56 place-items-center rounded-2xl border border-dashed border-[#EAE6DF] bg-[#FAF9F6] text-center">
                  <div>
                    <BarChart3
                      aria-hidden="true"
                      size={28}
                      className="mx-auto text-[#A8A29E]"
                    />
                    <p className="mt-2 text-sm font-medium text-[#1C1917]">
                      No sales data in this period
                    </p>
                    <p className="mt-0.5 text-xs text-[#57534E]">
                      Try switching to a wider date range above.
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Animated Payment Method Donut */}
            <section
              className="animate-report-pop flex flex-col justify-between rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)] sm:p-6"
              style={{ animationDelay: "90ms" }}
            >
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-[#D97706] uppercase">
                  Payment mix
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-[#1C1917]">
                  Settlement split
                </h2>
              </div>

              <div className="my-5 flex items-center justify-center">
                <div className="relative size-44">
                  <svg viewBox="0 0 140 140" className="size-full -rotate-90">
                    <circle
                      cx="70"
                      cy="70"
                      r="56"
                      fill="none"
                      stroke="#F5F3EE"
                      strokeWidth="16"
                    />
                    {donutSegments.map((seg) => {
                      if (seg.value <= 0) {
                        return null;
                      }
                      const isActive =
                        hoveredMethod === seg.key || method === seg.key;
                      return (
                        <circle
                          key={seg.key}
                          cx="70"
                          cy="70"
                          r="56"
                          fill="none"
                          stroke={methodMeta[seg.key].color}
                          strokeWidth={isActive ? 20 : 16}
                          strokeLinecap="round"
                          strokeDasharray={`${seg.dashLength} ${2 * Math.PI * 56}`}
                          strokeDashoffset={seg.dashOffset}
                          onMouseEnter={() => setHoveredMethod(seg.key)}
                          onMouseLeave={() => setHoveredMethod(null)}
                          onClick={() =>
                            setMethod((prev) =>
                              prev === seg.key ? "all" : seg.key,
                            )
                          }
                          className="cursor-pointer transition-all duration-700 ease-out"
                        />
                      );
                    })}
                  </svg>
                  <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                    <div>
                      <p className="text-[10px] font-semibold tracking-wider text-[#57534E] uppercase">
                        {hoveredMethod
                          ? methodMeta[hoveredMethod].label
                          : "Total"}
                      </p>
                      <p className="font-mono text-base font-bold text-[#1C1917]">
                        {compactPesoFormatter.format(
                          hoveredMethod === "cash"
                            ? cashTotal
                            : hoveredMethod === "card"
                              ? cardTotal
                              : hoveredMethod === "gcash"
                                ? gcashTotal
                                : allMethodsTotal,
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {donutSegments.map((seg) => {
                  const Icon =
                    seg.key === "cash"
                      ? Banknote
                      : seg.key === "card"
                        ? CreditCard
                        : Smartphone;
                  const isSelected = method === seg.key;

                  return (
                    <button
                      key={seg.key}
                      type="button"
                      onMouseEnter={() => setHoveredMethod(seg.key)}
                      onMouseLeave={() => setHoveredMethod(null)}
                      onClick={() =>
                        setMethod((prev) =>
                          prev === seg.key ? "all" : seg.key,
                        )
                      }
                      className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition ${
                        isSelected
                          ? "border-[#1C1917] bg-[#FAF9F6]"
                          : "border-[#EAE6DF] bg-white hover:bg-[#FAF9F6]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-xs font-semibold text-[#1C1917]">
                        <span
                          className={`size-2.5 rounded-full ${methodMeta[seg.key].dot}`}
                        />
                        <Icon aria-hidden="true" size={14} className="text-[#57534E]" />
                        {methodMeta[seg.key].label}
                      </span>
                      <span className="flex items-center gap-2 font-mono text-xs">
                        <span className="text-[#57534E]">{seg.percent}%</span>
                        <span className="font-bold text-[#1C1917]">
                          {pesoFormatter.format(seg.value)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Animated Top-Selling Dishes Leaderboard */}
          <section className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#D97706] uppercase">
                  <Crown aria-hidden="true" size={13} />
                  Menu leaderboard
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-[#1C1917]">
                  Top selling dishes ({periodLabels[period]})
                </h2>
              </div>
              <span className="text-xs text-[#57534E]">
                Ranked by revenue
              </span>
            </div>

            {topDishes.length > 0 ? (
              <div key={`${period}-dishes`} className="mt-5 grid gap-3 md:grid-cols-2">
                {topDishes.map((dish, idx) => {
                  const pct = Math.max(
                    8,
                    Math.round((dish.revenue / maxDishRevenue) * 100),
                  );
                  const isTop = idx === 0;

                  return (
                    <div
                      key={dish.name}
                      className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6]/70 p-3.5 transition hover:border-[#D97706]/40 hover:bg-white"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`grid size-7 shrink-0 place-items-center rounded-xl text-xs font-bold ${
                              isTop
                                ? "bg-[#D97706] text-white shadow-xs"
                                : "bg-white text-[#1C1917] border border-[#EAE6DF]"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#1C1917]">
                              {dish.name}
                            </p>
                            <p className="text-xs text-[#57534E]">
                              {dish.quantity} sold
                            </p>
                          </div>
                        </div>
                        <p className="shrink-0 font-mono text-sm font-bold text-[#1C1917]">
                          {pesoFormatter.format(dish.revenue)}
                        </p>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#EAE6DF]/80">
                        <div
                          style={{
                            width: `${pct}%`,
                            animationDelay: `${idx * 75}ms`,
                          }}
                          className={`animate-report-fill h-full rounded-full ${
                            isTop
                              ? "bg-gradient-to-r from-[#D97706] to-[#FBBF24]"
                              : "bg-gradient-to-r from-[#263d32] to-[#52826a]"
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 rounded-2xl bg-[#FAF9F6] px-4 py-8 text-center text-sm text-[#57534E]">
                No ordered dishes recorded in this period yet.
              </p>
            )}
          </section>
        </div>
      ) : null}

      {view === "all" || view === "transactions" ? (
        <section className="animate-report-pop overflow-hidden rounded-3xl border border-[#EAE6DF] bg-white shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE6DF] px-5 py-4">
            <h2 className="text-base font-bold text-[#1C1917]">
              Payment transactions ({filteredTransactions.length})
            </h2>
            <span className="text-xs font-medium text-[#57534E]">
              {periodLabels[period]}
              {method !== "all" ? ` · ${methodMeta[method].label}` : ""}
            </span>
          </div>

          {filteredTransactions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EAE6DF] bg-[#FAF9F6] text-[11px] font-semibold tracking-wider text-[#57534E] uppercase">
                  <tr>
                    <th className="px-4 py-3">Date &amp; time</th>
                    <th className="px-4 py-3">Order ref</th>
                    <th className="px-4 py-3">Payment ref</th>
                    <th className="px-4 py-3">Table</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3 text-right">Amount due</th>
                    <th className="px-4 py-3 text-right">Received</th>
                    <th className="px-4 py-3 text-right">Change</th>
                    <th className="px-4 py-3">Recorded by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE6DF]/70">
                  {filteredTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      className="transition-colors hover:bg-[#FAF9F6]"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[#57534E]">
                        {new Date(tx.recorded_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1C1917]">
                        {tx.order_reference}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#57534E]">
                        {tx.reference_number || "—"}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#1C1917]">
                        {formatTableLabel(tx.table_number)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${methodMeta[tx.method].soft}`}
                        >
                          {tx.method}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#1C1917]">
                        {pesoFormatter.format(tx.amount_due_snapshot)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#57534E]">
                        {pesoFormatter.format(tx.amount_received)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#57534E]">
                        {pesoFormatter.format(tx.change_given)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#1C1917]">
                        {tx.recorded_by_name}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-12 text-center text-sm text-[#57534E]">
              No payment transactions recorded for this filter.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
