import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock3,
  ConciergeBell,
  LayoutGrid,
  Sparkles,
  Users,
} from "lucide-react";
import { ReceptionOrdersPanel } from "@/components/staff/reception-orders-panel";
import { TableOperations } from "@/components/staff/table-operations";
import { getRestaurantSettings } from "@/lib/menu/queries";
import { getKitchenOrders } from "@/lib/orders/queries";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/server";

export default async function StaffPage() {
  const profile = await requirePermission("manage_tables");
  const supabase = await createClient();
  await supabase.rpc("release_expired_table_sessions").then(
    () => undefined,
    () => undefined,
  );
  const [tablesResult, sessionsResult, activeSessionsResult, settings, allOrders] =
    await Promise.all([
      supabase
        .from("restaurant_tables")
        .select("id, table_number, public_code, status")
        .order("table_number"),
      supabase
        .from("dining_sessions")
        .select("id, table_id, status, started_at")
        .order("started_at", { ascending: false })
        .limit(6),
      supabase
        .from("dining_sessions")
        .select("id", { count: "exact", head: true })
        .eq("status", "active"),
      getRestaurantSettings(),
      getKitchenOrders(),
    ]);

  const activeOrders = allOrders.filter(
    (order) => order.status !== "completed" && order.status !== "cancelled",
  );
  const relevantSessionIds = Array.from(
    new Set(allOrders.map((order) => order.dining_session_id)),
  );
  const paymentsResult =
    relevantSessionIds.length > 0
      ? await supabase
          .from("payments")
          .select(
            "dining_session_id, method, amount_due_snapshot, amount_received, change_given, reference_number, recorded_at",
          )
          .in("dining_session_id", relevantSessionIds)
      : { data: [], error: null };
  const paidPayments = (paymentsResult.data ?? []).map((p) => ({
    dining_session_id: p.dining_session_id,
    method: p.method,
    amount_due_snapshot: Number(p.amount_due_snapshot),
    amount_received: Number(p.amount_received),
    change_given: Number(p.change_given),
    reference_number: p.reference_number,
    recorded_at: p.recorded_at,
  }));

  if (tablesResult.error) {
    throw new Error("Unable to load restaurant tables.");
  }

  if (sessionsResult.error) {
    throw new Error("Unable to load recent table arrivals.");
  }

  if (activeSessionsResult.error) {
    throw new Error("Unable to load active guest sessions.");
  }

  if (activeSessionsResult.count === null) {
    throw new Error("Unable to count active guest sessions.");
  }

  const tables = tablesResult.data ?? [];
  const recentSessions = sessionsResult.data ?? [];
  const availableCount = tables.filter((table) => table.status === "available").length;
  const occupiedCount = tables.filter((table) => table.status === "occupied").length;
  const cleaningCount = tables.filter((table) => table.status === "cleaning").length;
  const activeSessionCount = activeSessionsResult.count;
  const occupancyPercent = tables.length
    ? Math.round((occupiedCount / tables.length) * 100)
    : 0;
  const tableNumbers = new Map(
    tables.map((table) => [table.id, table.table_number]),
  );
  const metrics = [
    {
      label: "Total tables",
      value: tables.length,
      note: "Across your floor",
      icon: LayoutGrid,
      style: "from-cyan-400/20 to-blue-500/5 text-cyan-300",
    },
    {
      label: "Available now",
      value: availableCount,
      note: "Ready for guests",
      icon: ArrowUpRight,
      style: "from-emerald-400/20 to-teal-500/5 text-emerald-300",
    },
    {
      label: "In service",
      value: occupiedCount,
      note: "Currently occupied",
      icon: Users,
      style: "from-violet-400/20 to-fuchsia-500/5 text-violet-300",
    },
    {
      label: "Needs reset",
      value: cleaningCount,
      note: "Awaiting a clean",
      icon: Sparkles,
      style: "from-amber-300/20 to-orange-500/5 text-amber-300",
    },
  ];

  return (
    <div className="space-y-8">
      <section className="dashboard-enter relative isolate overflow-hidden rounded-3xl bg-[#111b2d] p-6 text-white shadow-xl shadow-slate-950/10 sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-20 -z-10 size-72 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 right-1/3 -z-10 size-64 rounded-full bg-indigo-500/15 blur-3xl" />
        <div className="flex flex-col gap-7 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-200">
              <span className="size-1.5 animate-pulse rounded-full bg-cyan-300" />
              Reception desk
            </p>
            <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
              Good to see you, {profile.full_name.split(" ")[0]}.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
              Your floor at a glance. Welcome guests, assign tables, and keep
              service moving.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-cyan-300 px-4 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
              href="#table-operations"
            >
              <ConciergeBell aria-hidden="true" size={17} />
              Manage tables
            </Link>
          </div>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((metric, index) => {
            const Icon = metric.icon;
            return (
              <article
                className={`dashboard-enter rounded-2xl border border-white/10 bg-gradient-to-br ${metric.style} p-4`}
                key={metric.label}
                style={{ animationDelay: `${index * 70}ms` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-300">
                      {metric.label}
                    </p>
                    <p className="mt-3 text-3xl font-semibold tracking-tight text-white">
                      {metric.value}
                    </p>
                  </div>
                  <span className="grid size-9 place-items-center rounded-xl bg-white/10">
                    <Icon aria-hidden="true" size={18} />
                  </span>
                </div>
                <p className="mt-3 text-xs text-slate-300">{metric.note}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <article className="dashboard-enter rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Floor pulse
              </p>
              <h2 className="mt-2 text-lg font-semibold">Table availability</h2>
            </div>
            <span className="rounded-lg bg-secondary px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
              Current snapshot
            </span>
          </div>
          <div className="mt-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-4xl font-semibold tracking-tight">
                {occupancyPercent}
                <span className="ml-1 text-xl text-muted-foreground">%</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                of your tables are in service
              </p>
            </div>
            <p className="text-sm font-medium">
              {occupiedCount}
              <span className="text-muted-foreground"> / {tables.length} tables</span>
            </p>
          </div>
          <div
            aria-label={`${occupancyPercent}% of tables are occupied`}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={occupancyPercent}
            className="mt-5 h-2.5 overflow-hidden rounded-full bg-secondary"
            role="progressbar"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500 transition-[width] duration-700"
              style={{ width: `${occupancyPercent}%` }}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full bg-emerald-500" />
              {availableCount} ready
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full bg-violet-500" />
              {occupiedCount} in service
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full bg-amber-400" />
              {cleaningCount} resetting
            </span>
          </div>
        </article>

        <article className="dashboard-enter rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Guest flow
              </p>
              <h2 className="mt-2 text-lg font-semibold">Recent table activity</h2>
            </div>
            <span className="grid size-9 place-items-center rounded-xl bg-cyan-50 text-cyan-700">
              <Clock3 aria-hidden="true" size={17} />
            </span>
          </div>
          {recentSessions.length > 0 ? (
            <ul className="mt-4 divide-y divide-border">
              {recentSessions.slice(0, 5).map((session) => {
                const isActive = session.status === "active";
                return (
                  <li
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                    key={session.id}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-xl ${
                          isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {isActive ? (
                          <ArrowUpRight aria-hidden="true" size={17} />
                        ) : (
                          <ArrowDownRight aria-hidden="true" size={17} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          Table {tableNumbers.get(session.table_id) ?? "—"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {isActive ? "Guest session started" : "Session closed"}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(session.started_at).toLocaleTimeString("en-US", {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-border bg-secondary/40 px-4 py-6 text-center">
              <p className="text-sm font-medium">No arrivals yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                New table sessions will show up here.
              </p>
            </div>
          )}
          <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
            {activeSessionCount} active{" "}
            {activeSessionCount === 1 ? "guest session" : "guest sessions"}
          </p>
        </article>
      </section>

      <ReceptionOrdersPanel
        orders={activeOrders}
        profile={profile}
        paidPayments={paidPayments}
        settings={settings}
      />

      <div id="table-operations">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Reception tools
            </p>
            <h2 className="mt-1 text-xl font-semibold">Table operations</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Print table QR codes, set idle expiry, or release tables.
          </p>
        </div>
        <TableOperations
          tables={tables}
          initialExpiryMinutes={settings.qr_idle_expiry_minutes}
          restaurantName={settings.restaurant_name}
        />
      </div>
    </div>
  );
}
