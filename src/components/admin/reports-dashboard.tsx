"use client";

import {
  Activity,
  Banknote,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Receipt,
  Search,
  TrendingUp,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import {
  createTransactionsCsv,
  createTransactionsWorkbook,
  getTransactionExportFilename,
} from "@/lib/reports/transaction-export";
import { createClient } from "@/lib/supabase/browser";
import type {
  ReportActivity,
  ReportOrderItem,
  ReportTransaction,
} from "@/app/admin/reports/page";

type PeriodFilter = "today" | "week" | "month" | "year" | "all";
type SectionFilter = "all" | "reports" | "transactions" | "activities";
type MethodFilter = "all" | "cash" | "card" | "gcash";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

const periodLabels: Record<PeriodFilter, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  year: "This year",
  all: "All time",
};

const sectionLabels: Record<SectionFilter, string> = {
  all: "All views",
  reports: "Reports only",
  transactions: "Transactions only",
  activities: "Activities only",
};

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

function CornerReticles() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 left-2 size-2 border-t border-l border-[#263d32]/30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 right-2 size-2 border-t border-r border-[#263d32]/30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 left-2 size-2 border-b border-l border-[#263d32]/30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2 bottom-2 size-2 border-r border-b border-[#263d32]/30"
      />
    </>
  );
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

export function ReportsDashboard({
  transactions,
  activities,
  orderItems,
}: {
  transactions: ReportTransaction[];
  activities: ReportActivity[];
  orderItems: ReportOrderItem[];
}) {
  const router = useRouter();
  const [period, setPeriod] = useState<PeriodFilter>("today");
  const [section, setSection] = useState<SectionFilter>("all");
  const [method, setMethod] = useState<MethodFilter>("all");
  const [query, setQuery] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("admin-reports-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => router.refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "audit_events" },
        () => router.refresh(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredTransactions = useMemo(
    () =>
      transactions.filter((tx) => {
        if (!isInPeriod(tx.recorded_at, period)) {
          return false;
        }
        if (method !== "all" && tx.method !== method) {
          return false;
        }
        if (normalizedQuery) {
          const haystack =
            `${tx.table_number} ${tx.method} ${tx.recorded_by_name} ${tx.order_reference} ${tx.reference_number ?? ""}`.toLowerCase();
          if (!haystack.includes(normalizedQuery)) {
            return false;
          }
        }
        return true;
      }),
    [transactions, period, method, normalizedQuery],
  );

  const filteredActivities = useMemo(
    () =>
      activities.filter((act) => {
        if (!isInPeriod(act.created_at, period)) {
          return false;
        }
        if (normalizedQuery) {
          const haystack =
            `${act.actor_name} ${act.action} ${act.entity_type} ${act.details ?? ""}`.toLowerCase();
          if (!haystack.includes(normalizedQuery)) {
            return false;
          }
        }
        return true;
      }),
    [activities, period, normalizedQuery],
  );

  const filteredOrderItems = useMemo(
    () => orderItems.filter((item) => isInPeriod(item.created_at, period)),
    [orderItems, period],
  );

  const totalRevenue = filteredTransactions.reduce(
    (sum, tx) => sum + tx.amount_due_snapshot,
    0,
  );
  const cashTotal = filteredTransactions
    .filter((tx) => tx.method === "cash")
    .reduce((sum, tx) => sum + tx.amount_due_snapshot, 0);
  const cardTotal = filteredTransactions
    .filter((tx) => tx.method === "card" || tx.method === "gcash")
    .reduce((sum, tx) => sum + tx.amount_due_snapshot, 0);
  const averageTicket =
    filteredTransactions.length > 0
      ? totalRevenue / filteredTransactions.length
      : 0;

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
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 6);
  }, [filteredOrderItems]);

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
      <section className="hud-glass-card rounded-2xl p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5" aria-label="Time period filter">
            {(Object.keys(periodLabels) as PeriodFilter[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  period === key
                    ? "bg-[#263d32] text-white"
                    : "border border-border bg-white text-muted-foreground hover:text-foreground"
                }`}
              >
                {periodLabels[key]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5" aria-label="Section filter">
            {(Object.keys(sectionLabels) as SectionFilter[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  section === key
                    ? "bg-[#b46b33] text-white"
                    : "border border-border bg-white text-muted-foreground hover:text-foreground"
                }`}
              >
                {sectionLabels[key]}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="relative block">
              <Search
                aria-hidden="true"
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search table, staff, action..."
                className="h-9 w-60 rounded-lg border border-input bg-white pr-3 pl-9 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>

            <select
              aria-label="Filter by payment method"
              value={method}
              onChange={(event) => setMethod(event.target.value as MethodFilter)}
              className="h-9 rounded-lg border border-input bg-white px-3 text-xs font-medium"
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
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1B3B2B] px-3 text-xs font-semibold text-white transition hover:bg-[#263d32] disabled:opacity-50"
            >
              <FileSpreadsheet aria-hidden="true" size={14} />
              {isExporting ? "Preparing Excel..." : "Export Excel"}
            </button>
            <button
              type="button"
              onClick={exportTransactionsCsv}
              disabled={filteredTransactions.length === 0 || isExporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-xs font-semibold hover:bg-secondary disabled:opacity-50"
            >
              <FileText aria-hidden="true" size={14} />
              Export CSV
            </button>
          </div>
        </div>
      </section>

      {section === "all" || section === "reports" ? (
        <div className="space-y-5">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="hud-glass-card rounded-2xl p-5">
              <CornerReticles />
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-semibold tracking-wide uppercase">
                  Total revenue
                </span>
                <TrendingUp aria-hidden="true" size={17} />
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#1f3329]">
                {pesoFormatter.format(totalRevenue)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {filteredTransactions.length} settled{" "}
                {filteredTransactions.length === 1 ? "session" : "sessions"}
              </p>
            </div>

            <div className="hud-glass-card rounded-2xl p-5">
              <CornerReticles />
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-semibold tracking-wide uppercase">
                  Cash payments
                </span>
                <Banknote aria-hidden="true" size={17} />
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#1f3329]">
                {pesoFormatter.format(cashTotal)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Counter &amp; server cash
              </p>
            </div>

            <div className="hud-glass-card rounded-2xl p-5">
              <CornerReticles />
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-semibold tracking-wide uppercase">
                  Card / Digital
                </span>
                <CreditCard aria-hidden="true" size={17} />
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#1f3329]">
                {pesoFormatter.format(cardTotal)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Card &amp; GCash settlements
              </p>
            </div>

            <div className="hud-glass-card rounded-2xl p-5">
              <CornerReticles />
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-semibold tracking-wide uppercase">
                  Avg bill
                </span>
                <Receipt aria-hidden="true" size={17} />
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[#1f3329]">
                {pesoFormatter.format(averageTicket)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {filteredOrderItems.reduce((s, i) => s + i.quantity, 0)} dishes ordered
              </p>
            </div>
          </section>

          <section className="hud-glass-card rounded-2xl p-5">
            <h2 className="text-base font-semibold">
              Top selling dishes ({periodLabels[period]})
            </h2>
            {topDishes.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {topDishes.map((dish) => (
                  <div
                    key={dish.name}
                    className="flex items-center justify-between rounded-xl border border-border/70 bg-white/80 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{dish.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {dish.quantity} sold
                      </p>
                    </div>
                    <p className="font-mono text-sm font-semibold text-primary">
                      {pesoFormatter.format(dish.revenue)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                No ordered dishes recorded in this period yet.
              </p>
            )}
          </section>
        </div>
      ) : null}

      {section === "all" || section === "transactions" ? (
        <section className="hud-glass-card overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-border/70 px-5 py-4">
            <h2 className="text-base font-semibold">
              Transactions ({filteredTransactions.length})
            </h2>
            <span className="text-xs text-muted-foreground">
              {periodLabels[period]}
            </span>
          </div>

          {filteredTransactions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border/70 bg-secondary/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Date &amp; time</th>
                    <th className="px-4 py-3">Ref#</th>
                    <th className="px-4 py-3">Table</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Amount due</th>
                    <th className="px-4 py-3">Received</th>
                    <th className="px-4 py-3">Change</th>
                    <th className="px-4 py-3">Recorded by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-white/60">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {new Date(tx.recorded_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">
                        {tx.reference_number || "—"}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {/^table\s+/i.test(tx.table_number)
                          ? tx.table_number
                          : `Table ${tx.table_number}`}
                      </td>
                      <td className="px-4 py-3 uppercase">
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold">
                          {tx.method}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold">
                        {pesoFormatter.format(tx.amount_due_snapshot)}
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        {pesoFormatter.format(tx.amount_received)}
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        {pesoFormatter.format(tx.change_given)}
                      </td>
                      <td className="px-4 py-3 text-xs">{tx.recorded_by_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              No payment transactions recorded for this filter.
            </p>
          )}
        </section>
      ) : null}

      {section === "all" || section === "activities" ? (
        <section className="hud-glass-card overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-border/70 px-5 py-4">
            <div className="flex items-center gap-2">
              <Activity aria-hidden="true" size={16} className="text-primary" />
              <h2 className="text-base font-semibold">
                Operational activities ({filteredActivities.length})
              </h2>
            </div>
            <span className="text-xs text-muted-foreground">
              {periodLabels[period]}
            </span>
          </div>

          {filteredActivities.length > 0 ? (
            <ul className="divide-y divide-border/60">
              {filteredActivities.map((act) => (
                <li
                  key={act.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {act.details || act.action}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Actor: <span className="font-medium">{act.actor_name}</span> ·{" "}
                      <span className="font-mono">{act.action}</span>
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {new Date(act.created_at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              No operational activities recorded for this filter.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
