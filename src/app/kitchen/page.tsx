import Link from "next/link";
import {
  ArrowRight,
  ChefHat,
  CircleDot,
  ClipboardList,
  Clock3,
  CookingPot,
  Radio,
  Utensils,
} from "lucide-react";

const stations = [
  { label: "Incoming", icon: ClipboardList, detail: "New tickets" },
  { label: "Preparing", icon: CookingPot, detail: "On the line" },
  { label: "Ready", icon: Utensils, detail: "For service" },
];

export default function KitchenPage() {
  return (
    <div className="space-y-8">
      <section className="dashboard-enter relative isolate overflow-hidden rounded-3xl bg-[#111b2d] p-6 text-white shadow-xl shadow-slate-950/10 sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-24 -z-10 size-72 rounded-full bg-fuchsia-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 -z-10 size-64 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="flex flex-col gap-7 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-fuchsia-200">
              <span className="size-1.5 animate-pulse rounded-full bg-fuchsia-300" />
              Kitchen command
            </p>
            <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
              The pass is yours.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
              A focused station view for incoming tickets, prep, and service
              handoff.
            </p>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-amber-300/20 bg-amber-300/10 px-3.5 py-2.5 text-sm font-medium text-amber-100">
            <Radio aria-hidden="true" className="text-amber-300" size={17} />
            Order feed not connected
          </div>
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {stations.map((station, index) => {
            const Icon = station.icon;
            return (
              <article
                className="dashboard-enter rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                key={station.label}
                style={{ animationDelay: `${index * 80}ms` }}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-white/10 text-cyan-200">
                    <Icon aria-hidden="true" size={19} />
                  </span>
                  <span className="text-2xl font-semibold text-white/80">—</span>
                </div>
                <p className="mt-4 text-sm font-semibold">{station.label}</p>
                <p className="mt-1 text-xs text-slate-400">{station.detail}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <article className="dashboard-enter rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Ticket board
              </p>
              <h2 className="mt-2 text-lg font-semibold">Service pipeline</h2>
            </div>
            <span className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">
              <CircleDot aria-hidden="true" size={14} />
              Waiting for order data
            </span>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {stations.map((station) => (
              <section
                className="min-h-44 rounded-xl border border-border bg-slate-50/70 p-4"
                key={station.label}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{station.label}</h3>
                  <span className="rounded-md bg-white px-2 py-1 text-xs font-semibold text-muted-foreground">
                    —
                  </span>
                </div>
                <div className="mt-5 grid min-h-20 place-items-center rounded-lg border border-dashed border-border px-3 text-center">
                  <p className="text-xs leading-5 text-muted-foreground">
                    Tickets will appear when ordering is enabled.
                  </p>
                </div>
              </section>
            ))}
          </div>
        </article>

        <aside className="dashboard-enter flex flex-col rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-6">
          <div className="grid size-11 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
            <ChefHat aria-hidden="true" size={21} />
          </div>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Station status
          </p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">
            Ready when orders are.
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            This workspace is protected for kitchen staff, but the current app
            does not yet save or deliver customer orders. No sample tickets are
            shown as real work.
          </p>
          <div className="mt-6 space-y-3 border-t border-border pt-5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">Kitchen workspace</span>
              <span className="font-medium text-emerald-700">Available</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">Live order tickets</span>
              <span className="font-medium text-amber-700">Not configured</span>
            </div>
          </div>
          <Link
            className="mt-auto inline-flex items-center gap-2 pt-6 text-sm font-semibold text-primary transition hover:gap-3"
            href="/account"
          >
            View your account
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </aside>
      </section>

      <section className="dashboard-enter flex flex-col gap-3 rounded-2xl border border-cyan-900/10 bg-gradient-to-r from-cyan-50 via-white to-indigo-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="text-sm font-semibold">Waiting for the first ticket</p>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            Once customer ordering is connected, this board can show kitchen
            tickets and their real preparation status.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-xs font-medium text-muted-foreground">
          <Clock3 aria-hidden="true" size={15} />
          Queue is idle
        </span>
      </section>
    </div>
  );
}
