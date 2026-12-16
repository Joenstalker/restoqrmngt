import Link from "next/link";
import { ChefHat, ConciergeBell, Table2, Users } from "lucide-react";
import { hasPermission } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

export default async function AdminOverviewPage() {
  const profile = await requirePermission("view_overview");
  const supabase = await createClient();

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
        <div className="rounded-2xl border border-border bg-white p-5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wide">
              Total tables
            </span>
            <Table2 aria-hidden="true" size={18} />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight">
            {tables.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {availableCount} available · {occupiedCount} occupied · {cleaningCount} cleaning
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-white p-5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wide">
              Active sessions
            </span>
            <ConciergeBell aria-hidden="true" size={18} />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight">
            {activeSessionsCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Tables currently hosting guests
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-white p-5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold uppercase tracking-wide">
              Kitchen queue
            </span>
            <ChefHat aria-hidden="true" size={18} />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight">Ready</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Kitchen display is active
          </p>
        </div>

        {profile.role === "admin" ? (
          <div className="rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Staff accounts
              </span>
              <Users aria-hidden="true" size={18} />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight">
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
              className="rounded-2xl border border-border bg-white p-5 transition-colors hover:bg-secondary/60"
            >
              <p className="font-semibold">Staff &amp; RBAC management</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Invite employees, view profiles, and configure role or global permissions.
              </p>
            </Link>
          ) : null}

          {hasPermission(profile, "manage_tables") ? (
            <Link
              href="/staff"
              className="rounded-2xl border border-border bg-white p-5 transition-colors hover:bg-secondary/60"
            >
              <p className="font-semibold">Reception desk</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Create tables, assign dining sessions, and generate guest QR codes.
              </p>
            </Link>
          ) : null}

          {hasPermission(profile, "view_kitchen") ? (
            <Link
              href="/kitchen"
              className="rounded-2xl border border-border bg-white p-5 transition-colors hover:bg-secondary/60"
            >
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
