import "server-only";

import { connection } from "next/server";
import { getAuthenticatedSubject } from "@/lib/auth/server";
import type {
  ActiveGuestSession,
  OrderItemSnapshot,
  OrderRecord,
  OrderStatus,
} from "@/lib/orders/types";
import { createClient } from "@/lib/supabase/server";

export async function getActiveGuestSession(): Promise<ActiveGuestSession | null> {
  await connection();
  let subject: string | null = null;
  try {
    subject = await getAuthenticatedSubject();
  } catch (error) {
    console.warn(
      "[getActiveGuestSession] auth lookup failed; continuing without active session:",
      error instanceof Error ? error.message : error,
    );
    return null;
  }

  if (!subject) {
    return null;
  }

  const supabase = await createClient();
  const { data: memberships, error: membershipError } = await supabase
    .from("dining_session_members")
    .select("session_id")
    .eq("auth_user_id", subject)
    .is("revoked_at", null)
    .order("joined_at", { ascending: false })
    .limit(5);

  if (membershipError || !memberships || memberships.length === 0) {
    return null;
  }

  for (const membership of memberships) {
    const { data: session } = await supabase
      .from("dining_sessions")
      .select("id, table_id")
      .eq("id", membership.session_id)
      .eq("status", "active")
      .maybeSingle();

    if (!session) {
      continue;
    }

    const { data: table } = await supabase
      .from("restaurant_tables")
      .select("table_number")
      .eq("id", session.table_id)
      .maybeSingle();

    if (table) {
      return {
        sessionId: session.id,
        tableNumber: table.table_number,
      };
    }
  }

  return null;
}

type RawOrderItemRow = {
  id: string;
  order_id: string;
  menu_item_id: string;
  item_name_snapshot: string;
  unit_price_snapshot: number | string;
  quantity: number;
  line_subtotal: number | string;
  serve_timing?: string | null;
  item_status?: string | null;
};

function groupOrderItems(rawItems: RawOrderItemRow[] | null | undefined) {
  const itemsByOrder = new Map<string, OrderItemSnapshot[]>();
  (rawItems ?? []).forEach((item) => {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push({
      id: item.id,
      menu_item_id: item.menu_item_id,
      item_name_snapshot: item.item_name_snapshot,
      unit_price_snapshot: Number(item.unit_price_snapshot),
      quantity: item.quantity,
      line_subtotal: Number(item.line_subtotal),
      serve_timing: item.serve_timing === "later" ? "later" : "now",
      item_status: (item.item_status ?? "pending") as OrderStatus,
    });
    itemsByOrder.set(item.order_id, list);
  });
  return itemsByOrder;
}

export async function getSessionOrders(
  sessionId: string,
  tableNumber: string,
): Promise<OrderRecord[]> {
  await connection();
  const supabase = await createClient();

  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select(
      "id, order_ref, dining_session_id, status, notes, cancel_reason, created_at, updated_at",
    )
    .eq("dining_session_id", sessionId)
    .order("created_at", { ascending: false });

  if (ordersError || !orders || orders.length === 0) {
    return [];
  }

  const orderIds = orders.map((order) => order.id);
  const { data: rawItems } = await supabase
    .from("order_items")
    .select(
      "id, order_id, menu_item_id, item_name_snapshot, unit_price_snapshot, quantity, line_subtotal, serve_timing, item_status",
    )
    .in("order_id", orderIds);

  const itemsByOrder = groupOrderItems(rawItems);

  return orders.map((order) => {
    const items = itemsByOrder.get(order.id) ?? [];
    const total = items.reduce((sum, item) => sum + item.line_subtotal, 0);
    return {
      id: order.id,
      order_ref:
        order.order_ref ??
        `ORD-${order.id.replace(/-/g, "").slice(0, 6).toUpperCase()}`,
      dining_session_id: order.dining_session_id,
      table_number: tableNumber,
      status: order.status as OrderStatus,
      notes: order.notes,
      cancel_reason: order.cancel_reason ?? null,
      created_at: order.created_at,
      updated_at: order.updated_at,
      items,
      total,
    };
  });
}

export async function getKitchenOrders(): Promise<OrderRecord[]> {
  await connection();
  const supabase = await createClient();

  const [activeResult, recentDoneResult] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, order_ref, dining_session_id, status, notes, cancel_reason, created_at, updated_at",
      )
      .not("status", "in", "(completed,cancelled)")
      .order("created_at", { ascending: true })
      .limit(200),
    supabase
      .from("orders")
      .select(
        "id, order_ref, dining_session_id, status, notes, cancel_reason, created_at, updated_at",
      )
      .in("status", ["completed", "cancelled"])
      .order("updated_at", { ascending: false })
      .limit(40),
  ]);

  if (activeResult.error) {
    console.error("[getKitchenOrders] active orders error:", activeResult.error.message);
  }
  if (recentDoneResult.error) {
    console.error("[getKitchenOrders] recent done orders error:", recentDoneResult.error.message);
  }

  const orders = [...(activeResult.data ?? []), ...(recentDoneResult.data ?? [])];

  if (orders.length === 0) {
    return [];
  }

  const sessionIds = [...new Set(orders.map((order) => order.dining_session_id))];
  const orderIds = orders.map((order) => order.id);

  const [{ data: sessions }, { data: rawItems }] = await Promise.all([
    supabase
      .from("dining_sessions")
      .select("id, table_id")
      .in("id", sessionIds),
    supabase
      .from("order_items")
      .select(
        "id, order_id, menu_item_id, item_name_snapshot, unit_price_snapshot, quantity, line_subtotal, serve_timing, item_status",
      )
      .in("order_id", orderIds),
  ]);

  const tableIds = [...new Set((sessions ?? []).map((s) => s.table_id))];
  const { data: tables } =
    tableIds.length > 0
      ? await supabase
          .from("restaurant_tables")
          .select("id, table_number")
          .in("id", tableIds)
      : { data: [] };

  const tableMap = new Map((tables ?? []).map((t) => [t.id, t.table_number]));
  const sessionTableMap = new Map(
    (sessions ?? []).map((s) => [s.id, tableMap.get(s.table_id) ?? "?"]),
  );

  const itemsByOrder = groupOrderItems(rawItems);

  return orders.map((order) => {
    const items = itemsByOrder.get(order.id) ?? [];
    const total = items.reduce((sum, item) => sum + item.line_subtotal, 0);
    return {
      id: order.id,
      order_ref:
        order.order_ref ??
        `ORD-${order.id.replace(/-/g, "").slice(0, 6).toUpperCase()}`,
      dining_session_id: order.dining_session_id,
      table_number: sessionTableMap.get(order.dining_session_id) ?? "?",
      status: order.status as OrderStatus,
      notes: order.notes,
      cancel_reason: order.cancel_reason ?? null,
      created_at: order.created_at,
      updated_at: order.updated_at,
      items,
      total,
    };
  });
}
