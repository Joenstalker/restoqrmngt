import { ReportsDashboard } from "@/components/admin/reports-dashboard";
import { requirePermission } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

export type ReportTransaction = {
  id: string;
  dining_session_id: string;
  table_number: string;
  method: "cash" | "card" | "gcash";
  amount_due_snapshot: number;
  amount_received: number;
  change_given: number;
  order_reference: string;
  reference_number: string | null;
  recorded_by_name: string;
  recorded_at: string;
};

export type ReportActivity = {
  id: string;
  actor_name: string;
  action: string;
  entity_type: string;
  details: string | null;
  created_at: string;
};

export type ReportOrderItem = {
  item_name_snapshot: string;
  quantity: number;
  line_subtotal: number;
  created_at: string;
};

export default async function AdminReportsPage() {
  await requirePermission("view_reports");
  const supabase = await createClient();

  const [
    { data: rawPayments },
    { data: rawAuditEvents },
    { data: rawOrderItems },
    { data: rawTables },
    { data: rawProfiles },
  ] = await Promise.all([
    supabase
      .from("payments")
      .select(
        "id, dining_session_id, recorded_by, method, amount_due_snapshot, amount_received, change_given, reference_number, recorded_at",
      )
      .order("recorded_at", { ascending: false })
      .limit(500),
    supabase
      .from("audit_events")
      .select("id, actor_name, action, entity_type, details, created_at")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("order_items")
      .select("item_name_snapshot, quantity, line_subtotal, created_at, orders!inner(status)")
      .neq("orders.status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("restaurant_tables").select("id, table_number"),
    supabase.from("user_profiles").select("id, full_name"),
  ]);

  const paidSessionIds = Array.from(
    new Set((rawPayments ?? []).map((payment) => payment.dining_session_id)),
  );
  const { data: rawSessions } =
    paidSessionIds.length > 0
      ? await supabase
          .from("dining_sessions")
          .select("id, table_id")
          .in("id", paidSessionIds)
      : { data: [] };

  const tableMap = new Map((rawTables ?? []).map((t) => [t.id, t.table_number]));
  const sessionTableMap = new Map(
    (rawSessions ?? []).map((s) => [s.id, tableMap.get(s.table_id) ?? "?"]),
  );
  const staffMap = new Map((rawProfiles ?? []).map((p) => [p.id, p.full_name]));

  let rawOrderReferences: { dining_session_id: string; order_ref: string }[] =
    [];

  if (paidSessionIds.length > 0) {
    const { data, error } = await supabase
      .from("orders")
      .select("dining_session_id, order_ref")
      .in("dining_session_id", paidSessionIds)
      .neq("status", "cancelled")
      .order("order_ref");

    if (error) {
      throw new Error("Unable to load transaction order references.");
    }

    rawOrderReferences = data ?? [];
  }

  const orderReferencesBySession = new Map<string, string[]>();
  rawOrderReferences.forEach(({ dining_session_id, order_ref }) => {
    const references = orderReferencesBySession.get(dining_session_id) ?? [];
    references.push(order_ref);
    orderReferencesBySession.set(dining_session_id, references);
  });

  const transactions: ReportTransaction[] = (rawPayments ?? []).map((p) => ({
    id: p.id,
    dining_session_id: p.dining_session_id,
    table_number: sessionTableMap.get(p.dining_session_id) ?? "?",
    method: p.method,
    amount_due_snapshot: Number(p.amount_due_snapshot),
    amount_received: Number(p.amount_received),
    change_given: Number(p.change_given),
    order_reference:
      orderReferencesBySession.get(p.dining_session_id)?.join(", ") ??
      "Unavailable",
    reference_number: p.reference_number,
    recorded_by_name: staffMap.get(p.recorded_by) ?? "Staff",
    recorded_at: p.recorded_at,
  }));

  const activities: ReportActivity[] = (rawAuditEvents ?? []).map((e) => ({
    id: e.id,
    actor_name: e.actor_name,
    action: e.action,
    entity_type: e.entity_type,
    details: e.details,
    created_at: e.created_at,
  }));

  const orderItems: ReportOrderItem[] = (rawOrderItems ?? []).map((item) => ({
    item_name_snapshot: item.item_name_snapshot,
    quantity: item.quantity,
    line_subtotal: Number(item.line_subtotal),
    created_at: item.created_at,
  }));

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Analytics &amp; audit</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Reports, transactions &amp; activities
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Filter by time range (today, week, month, year) and choose which operational view to inspect.
        </p>
      </header>

      <ReportsDashboard
        transactions={transactions}
        activities={activities}
        orderItems={orderItems}
      />
    </div>
  );
}
