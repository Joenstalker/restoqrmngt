"use client";

import { Banknote, BellRing, Check, Clock3, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { hasPermission, type UserProfile } from "@/lib/auth/roles";
import {
  nextOrderStage,
  orderStatusBadgeStyles,
  orderStatusLabels,
} from "@/lib/orders/transitions";
import type { OrderRecord, OrderStatus } from "@/lib/orders/types";
import { createClient } from "@/lib/supabase/browser";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

export function ReceptionOrdersPanel({
  orders,
  profile,
  paidSessionIds = [],
}: {
  orders: OrderRecord[];
  profile: UserProfile;
  paidSessionIds?: string[];
}) {
  const router = useRouter();
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const paidSet = new Set(paidSessionIds);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("reception-pending-orders")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
        },
        () => {
          router.refresh();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "order_items",
        },
        () => {
          router.refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);

  async function advanceOrder(orderId: string, nextStatus: OrderStatus) {
    setUpdatingKey(orderId);
    const supabase = createClient();
    const { error } = await supabase.rpc("update_order_status", {
      p_order_id: orderId,
      p_next_status: nextStatus,
    });
    setUpdatingKey(null);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update order",
        text: error.message || "Check your permissions and try again.",
      });
      return;
    }

    router.refresh();
  }

  async function advanceItem(itemId: string, nextStatus: OrderStatus) {
    setUpdatingKey(itemId);
    const supabase = createClient();
    const { error } = await supabase.rpc("update_order_item_status", {
      p_order_item_id: itemId,
      p_next_status: nextStatus,
    });
    setUpdatingKey(null);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to update dish",
        text: error.message || "Check your permissions and try again.",
      });
      return;
    }

    router.refresh();
  }

  async function deletePendingOrder(order: OrderRecord) {
    const { value: reason, isConfirmed } = await Swal.fire<string>({
      icon: "warning",
      title: `Cancel & delete ${order.order_ref}?`,
      text: "The customer will be notified that this order was cancelled and can place a new order.",
      input: "text",
      inputLabel: "Reason (optional)",
      inputPlaceholder: "e.g. Item unavailable or customer requested change",
      showCancelButton: true,
      confirmButtonText: "Delete order",
      cancelButtonText: "Keep order",
    });

    if (!isConfirmed) {
      return;
    }

    setUpdatingKey(`cancel-${order.id}`);
    const supabase = createClient();
    const { error } = await supabase.rpc("reception_cancel_order", {
      p_order_id: order.id,
      p_reason: reason?.trim() || null,
    });
    setUpdatingKey(null);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to cancel order",
        text: error.message || "Check your permissions and try again.",
      });
      return;
    }

    router.refresh();
  }

  async function recordPayment(order: OrderRecord) {
    const sessionTotal = orders
      .filter((item) => item.dining_session_id === order.dining_session_id)
      .reduce((sum, item) => sum + item.total, 0);

    const { value: formValues } = await Swal.fire<{
      method: "cash" | "card" | "gcash";
      received: number;
      reference: string;
    }>({
      title: `Record payment · ${order.table_number}`,
      html: `
        <div class="space-y-3 text-left text-sm">
          <p>Session food subtotal: <strong>${pesoFormatter.format(sessionTotal)}</strong></p>
          <label class="block">
            <span class="block text-xs font-semibold mb-1">Payment method</span>
            <select id="pay-method" class="w-full rounded-lg border px-3 py-2">
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="gcash">GCash</option>
            </select>
          </label>
          <label class="block">
            <span class="block text-xs font-semibold mb-1">Amount received (PHP)</span>
            <input id="pay-amount" type="number" step="0.01" min="${sessionTotal}" value="${sessionTotal.toFixed(2)}" class="w-full rounded-lg border px-3 py-2" />
          </label>
          <label class="block">
            <span class="block text-xs font-semibold mb-1">Reference # (optional for Card/GCash)</span>
            <input id="pay-ref" type="text" placeholder="Approval / Ref #" class="w-full rounded-lg border px-3 py-2" />
          </label>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: "Confirm payment",
      preConfirm: () => {
        const method = (
          document.getElementById("pay-method") as HTMLSelectElement
        ).value as "cash" | "card" | "gcash";
        const received = Number(
          (document.getElementById("pay-amount") as HTMLInputElement).value,
        );
        const reference = (
          document.getElementById("pay-ref") as HTMLInputElement
        ).value.trim();

        if (!received || received < sessionTotal) {
          Swal.showValidationMessage(
            `Enter at least ${pesoFormatter.format(sessionTotal)}.`,
          );
          return false;
        }
        return { method, received, reference };
      },
    });

    if (!formValues) {
      return;
    }

    setUpdatingKey(`pay-${order.dining_session_id}`);
    const supabase = createClient();
    const { error } = await supabase.rpc("record_session_payment", {
      p_session_id: order.dining_session_id,
      p_method: formValues.method,
      p_amount_received: formValues.received,
      p_reference_number: formValues.reference || null,
    });
    setUpdatingKey(null);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to record payment",
        text: error.message,
      });
      return;
    }

    await Swal.fire({
      icon: "success",
      title: "Payment recorded",
      timer: 1300,
      showConfirmButton: false,
    });
    router.refresh();
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-amber-100 text-amber-900">
            <BellRing aria-hidden="true" size={18} />
          </span>
          <div>
            <h2 className="text-lg font-semibold">
              Active table orders ({orders.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Confirm incoming orders, serve ready dishes individually, and complete served tables.
            </p>
          </div>
        </div>
      </div>

      {orders.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {orders.map((order) => {
            const orderAction = nextOrderStage[order.status];
            const canAdvanceOrder = orderAction
              ? hasPermission(profile, orderAction.permission)
              : false;

            return (
              <article
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-secondary/25 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-[#263d32]">
                        {/^table\s+/i.test(order.table_number)
                          ? order.table_number
                          : `Table ${order.table_number}`}
                      </p>
                      <p className="font-mono text-[11px] font-semibold text-muted-foreground">
                        {order.order_ref}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${orderStatusBadgeStyles[order.status]}`}
                    >
                      {orderStatusLabels[order.status]}
                    </span>
                  </div>

                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock3 aria-hidden="true" size={12} />
                    {new Date(order.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>

                  <ul className="mt-3 divide-y divide-border/60 text-sm">
                    {order.items.map((item) => {
                      const itemAction = nextOrderStage[item.item_status];
                      const canAdvanceItem = itemAction
                        ? hasPermission(profile, itemAction.permission)
                        : false;

                      return (
                        <li key={item.id} className="space-y-1 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 truncate">
                              <strong>{item.quantity}×</strong>{" "}
                              {item.item_name_snapshot}
                            </span>
                            <span className="shrink-0 text-xs font-medium text-muted-foreground">
                              {pesoFormatter.format(item.line_subtotal)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${orderStatusBadgeStyles[item.item_status]}`}
                              >
                                {orderStatusLabels[item.item_status]}
                              </span>
                              {item.serve_timing === "later" ? (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                  Serve later
                                </span>
                              ) : null}
                            </div>

                            {itemAction && canAdvanceItem ? (
                              <button
                                type="button"
                                disabled={updatingKey === item.id}
                                onClick={() =>
                                  advanceItem(item.id, itemAction.next)
                                }
                                className="rounded-lg border border-border bg-white px-2.5 py-1 text-[11px] font-semibold text-[#263d32] hover:bg-secondary disabled:opacity-60"
                              >
                                {updatingKey === item.id
                                  ? "..."
                                  : itemAction.itemLabel}
                              </button>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {order.notes ? (
                    <p className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-xs text-muted-foreground">
                      Note: {order.notes}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 space-y-2 border-t border-border/60 pt-3">
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>Total</span>
                    <span>{pesoFormatter.format(order.total)}</span>
                  </div>
                  {paidSet.has(order.dining_session_id) ? (
                    <p className="rounded-lg bg-emerald-100 px-3 py-1.5 text-center text-xs font-semibold text-emerald-900">
                      Session Paid
                    </p>
                  ) : hasPermission(profile, "manage_tables") ? (
                    <button
                      type="button"
                      disabled={updatingKey === `pay-${order.dining_session_id}`}
                      onClick={() => recordPayment(order)}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-[#263d32] transition hover:bg-secondary disabled:opacity-60"
                    >
                      <Banknote aria-hidden="true" size={14} />
                      Record payment (Cash / Card)
                    </button>
                  ) : null}
                  {orderAction && canAdvanceOrder ? (
                    <button
                      type="button"
                      disabled={updatingKey === order.id}
                      onClick={() => advanceOrder(order.id, orderAction.next)}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#263d32] px-4 text-sm font-semibold text-white transition hover:bg-[#385746] disabled:opacity-60"
                    >
                      <Check aria-hidden="true" size={16} />
                      {updatingKey === order.id
                        ? "Updating..."
                        : orderAction.orderLabel}
                    </button>
                  ) : (
                    <p className="rounded-lg bg-white px-3 py-2 text-center text-xs text-muted-foreground">
                      {order.status === "completed"
                        ? "Completed"
                        : "Waiting on assigned staff stage"}
                    </p>
                  )}
                  {order.status === "pending" &&
                  hasPermission(profile, "order_cancel") ? (
                    <button
                      type="button"
                      disabled={updatingKey === `cancel-${order.id}`}
                      onClick={() => deletePendingOrder(order)}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-destructive/30 bg-white px-3 text-xs font-semibold text-destructive transition hover:bg-destructive/5 disabled:opacity-60"
                    >
                      <Trash2 aria-hidden="true" size={14} />
                      {updatingKey === `cancel-${order.id}`
                        ? "Deleting..."
                        : "Delete / cancel order"}
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border bg-secondary/40 px-4 py-6 text-center text-sm text-muted-foreground">
          No active table orders right now.
        </p>
      )}
    </section>
  );
}
