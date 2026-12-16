"use client";

import { BellRing, Check, Clock3 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import {
  hasPermission,
  type AppPermission,
  type UserProfile,
} from "@/lib/auth/roles";
import type { OrderRecord, OrderStatus } from "@/lib/orders/types";
import { createClient } from "@/lib/supabase/browser";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

const nextStageAction: Partial<
  Record<
    OrderStatus,
    { next: OrderStatus; label: string; permission: AppPermission }
  >
> = {
  pending: {
    next: "accepted",
    label: "Confirm & send to kitchen",
    permission: "order_confirm",
  },
  accepted: {
    next: "preparing",
    label: "Start preparing",
    permission: "order_prepare",
  },
  preparing: {
    next: "ready",
    label: "Mark ready to serve",
    permission: "order_ready",
  },
  ready: {
    next: "served",
    label: "Mark served",
    permission: "order_serve",
  },
  served: {
    next: "completed",
    label: "Complete & release table",
    permission: "order_complete",
  },
};

const statusLabels: Record<OrderStatus, string> = {
  pending: "Awaiting reception",
  accepted: "Sent to kitchen",
  preparing: "Preparing",
  ready: "Ready to serve",
  served: "Served",
  completed: "Completed",
};

export function ReceptionOrdersPanel({
  orders,
  profile,
}: {
  orders: OrderRecord[];
  profile: UserProfile;
}) {
  const router = useRouter();
  const [updatingId, setUpdatingId] = useState<string | null>(null);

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
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);

  async function advanceOrder(orderId: string, nextStatus: OrderStatus) {
    setUpdatingId(orderId);
    const supabase = createClient();
    const { error } = await supabase.rpc("update_order_status", {
      p_order_id: orderId,
      p_next_status: nextStatus,
    });
    setUpdatingId(null);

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
              Confirm incoming orders and complete served orders based on your assigned RBAC permissions.
            </p>
          </div>
        </div>
      </div>

      {orders.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {orders.map((order) => {
            const action = nextStageAction[order.status];
            const canAdvance = action
              ? hasPermission(profile, action.permission)
              : false;

            return (
              <article
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-secondary/25 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-bold text-[#263d32]">
                      {/^table\s+/i.test(order.table_number)
                        ? order.table_number
                        : `Table ${order.table_number}`}
                    </p>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#263d32]">
                      {statusLabels[order.status]}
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
                    {order.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <span>
                          <strong>{item.quantity}×</strong> {item.item_name_snapshot}
                        </span>
                        <span className="text-xs font-medium text-muted-foreground">
                          {pesoFormatter.format(item.line_subtotal)}
                        </span>
                      </li>
                    ))}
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
                  {action && canAdvance ? (
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      onClick={() => advanceOrder(order.id, action.next)}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#263d32] px-4 text-sm font-semibold text-white transition hover:bg-[#385746] disabled:opacity-60"
                    >
                      <Check aria-hidden="true" size={16} />
                      {updatingId === order.id ? "Updating..." : action.label}
                    </button>
                  ) : (
                    <p className="rounded-lg bg-white px-3 py-2 text-center text-xs text-muted-foreground">
                      {order.status === "completed"
                        ? "Completed"
                        : "Waiting on assigned staff stage"}
                    </p>
                  )}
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
