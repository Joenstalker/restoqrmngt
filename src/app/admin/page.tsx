import Link from "next/link";
import { ChefHat, ConciergeBell, Table2, Users } from "lucide-react";
import { hasPermission } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

function HudCornerReticles() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 left-2 size-2 border-t border-l border-[#263d32]/35"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 right-2 size-2 border-t border-r border-[#263d32]/35"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 left-2 size-2 border-b border-l border-[#263d32]/35"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2 bottom-2 size-2 border-r border-b border-[#263d32]/35"
      />
    </>
  );
}

export default async function AdminOverviewPage() {
  const profile = await requirePermission("view_overview");
  const supabase = await createClient();

  await supabase.rpc("release_expired_table_sessions").then(
    () => undefined,
    () => undefined,
  );

  const [tablesResult, sessionsResult, staffResult] = await Promise.all([
    supabase.from("restaurant_tables").select("status"),
    supabase
      .from("dining_sessions")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    profile.role === "admin"
      ? supabase.from("user_profiles").select("is_active")
      : Promise.resolve({ data: null, error: null }),
  ]);

  const tables = tablesResult.data ?? [];
  const availableCount = tables.filter((t) => t.status === "available").length;
  const occupiedCount = tables.filter((t) => t.status === "occupied").length;
  const cleaningCount = tables.filter((t) => t.status === "cleaning").length;
  const activeSessionsCount = sessionsResult.count ?? 0;

  const staffRows = staffResult.data ?? [];
  const activeStaffCount = staffRows.filter((s) => s.is_active).length;

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Overview</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Restaurant overview
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Live snapshot of tables, active dining sessions, and team access.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="hud-glass-card rounded-2xl p-5">
          <HudCornerReticles />
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold tracking-wide uppercase">
              Total tables
            </span>
            <Table2 aria-hidden="true" size={18} />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#1f3329]">
            {tables.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {availableCount} available · {occupiedCount} occupied · {cleaningCount} cleaning
          </p>
        </div>

        <div className="hud-glass-card overflow-hidden rounded-2xl p-5">
          <HudCornerReticles />
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold tracking-wide uppercase">
              Active sessions
            </span>
            <ConciergeBell aria-hidden="true" size={18} />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#1f3329]">
            {activeSessionsCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Tables currently hosting guests
          </p>
          <svg
            aria-hidden="true"
            viewBox="0 0 240 16"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-3 bottom-1.5 h-3.5 w-[calc(100%-1.5rem)]"
          >
            <path
              d="M0 10 L142 10 L150 4 L157 13 L165 7 L172 10 L240 10"
              fill="none"
              stroke="rgba(16, 185, 129, 0.55)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="hud-glass-card rounded-2xl p-5">
          <HudCornerReticles />
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold tracking-wide uppercase">
              Kitchen queue
            </span>
            <ChefHat aria-hidden="true" size={18} />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <p className="font-mono text-3xl font-semibold tracking-tight text-[#1f3329]">
              Ready
            </p>
            <span
              aria-hidden="true"
              className="relative flex size-4 items-center justify-center"
            >
              <span className="animate-hud-radar absolute inset-0 rounded-full bg-emerald-400/50" />
              <span className="size-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.95)]" />
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Kitchen display is active
          </p>
        </div>

        {profile.role === "admin" ? (
          <div className="hud-glass-card rounded-2xl p-5">
            <HudCornerReticles />
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold tracking-wide uppercase">
                Staff accounts
              </span>
              <Users aria-hidden="true" size={18} />
            </div>
            <p className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums text-[#1f3329]">
              {activeStaffCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {staffRows.length} total registered accounts
            </p>
          </div>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Quick access</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {hasPermission(profile, "manage_staff") ? (
            <Link
              href="/admin/staff"
              className="hud-glass-card rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-[#263d32]/30"
            >
              <HudCornerReticles />
              <p className="font-semibold">Staff &amp; RBAC management</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Invite employees, view profiles, and configure role or global permissions.
              </p>
            </Link>
          ) : null}

          {hasPermission(profile, "manage_tables") ? (
            <Link
              href="/staff"
              className="hud-glass-card rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-[#263d32]/30"
            >
              <HudCornerReticles />
              <p className="font-semibold">Reception desk</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Create tables, assign dining sessions, and generate guest QR codes.
              </p>
            </Link>
          ) : null}

          {hasPermission(profile, "view_kitchen") ? (
            <Link
              href="/kitchen"
              className="hud-glass-card rounded-2xl p-5 transition-all hover:-translate-y-0.5 hover:border-[#263d32]/30"
            >
              <HudCornerReticles />
              <p className="font-semibold">Kitchen display</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Monitor incoming orders and preparation status.
              </p>
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
