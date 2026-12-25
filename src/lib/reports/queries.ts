import "server-only";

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

export async function getReportsData(): Promise<{
  transactions: ReportTransaction[];
  orderItems: ReportOrderItem[];
}> {
  const supabase = await createClient();

  const [
    { data: rawPayments },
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
      .limit(1000),
    supabase
      .from("order_items")
      .select(
        "item_name_snapshot, quantity, line_subtotal, created_at, orders!inner(status)",
      )
      .neq("orders.status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase.from("restaurant_tables").select("id, table_number"),
    supabase.from("user_profiles").select("id, full_name"),
  ]);

  const paidSessionIds = Array.from(
    new Set((rawPayments ?? []).map((payment) => payment.dining_session_id)),
  );

  const [{ data: rawSessions }, rawOrderRefsResult] =
    paidSessionIds.length > 0
      ? await Promise.all([
          supabase
            .from("dining_sessions")
            .select("id, table_id")
            .in("id", paidSessionIds),
          supabase
            .from("orders")
            .select("dining_session_id, order_ref")
            .in("dining_session_id", paidSessionIds)
            .neq("status", "cancelled")
            .order("order_ref"),
        ])
      : [{ data: [] }, { data: [], error: null }];

  if (rawOrderRefsResult.error) {
    throw new Error("Unable to load transaction order references.");
  }

  const tableMap = new Map((rawTables ?? []).map((t) => [t.id, t.table_number]));
  const sessionTableMap = new Map(
    (rawSessions ?? []).map((s) => [s.id, tableMap.get(s.table_id) ?? "?"]),
  );
  const staffMap = new Map((rawProfiles ?? []).map((p) => [p.id, p.full_name]));

  const orderReferencesBySession = new Map<string, string[]>();
  (rawOrderRefsResult.data ?? []).forEach(({ dining_session_id, order_ref }) => {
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

  const orderItems: ReportOrderItem[] = (rawOrderItems ?? []).map((item) => ({
    item_name_snapshot: item.item_name_snapshot,
    quantity: item.quantity,
    line_subtotal: Number(item.line_subtotal),
    created_at: item.created_at,
  }));

  return { transactions, orderItems };
}

export async function getActivityLogsData(): Promise<{
  activities: ReportActivity[];
  isTruncated: boolean;
}> {
  const supabase = await createClient();
  const limit = 2000;

  const { data: rawAuditEvents, error } = await supabase
    .from("audit_events")
    .select("id, actor_name, action, entity_type, details, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error("Unable to load activity logs.");
  }

  const rows = rawAuditEvents ?? [];

  return {
    activities: rows.map((e) => ({
      id: e.id,
      actor_name: e.actor_name,
      action: e.action,
      entity_type: e.entity_type,
      details: e.details,
      created_at: e.created_at,
    })),
    isTruncated: rows.length >= limit,
  };
}
