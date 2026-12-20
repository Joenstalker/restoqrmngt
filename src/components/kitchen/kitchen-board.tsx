"use client";

import { ChefHat, Clock3 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { hasPermission, type UserProfile } from "@/lib/auth/roles";
import {
  nextOrderStage,
  orderStatusBadgeStyles,
  orderStatusLabels,
} from "@/lib/orders/transitions";
import type { OrderRecord, OrderStatus } from "@/lib/orders/types";
import { createClient } from "@/lib/supabase/browser";

const filterTabs: { key: "active" | OrderStatus; label: string }[] = [
  { key: "active", label: "Kitchen queue" },
  { key: "accepted", label: "Confirmed" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready" },
  { key: "served", label: "Served" },
  { key: "completed", label: "Completed" },
];

function getElapsedMinutes(createdAt: string, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - new Date(createdAt).getTime()) / 60000));
}

function formatElapsed(createdAt: string, nowMs: number): string {
  const diffMinutes = getElapsedMinutes(createdAt, nowMs);
  if (diffMinutes < 1) {
    return "Just now";
  }
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  const hours = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  return `${hours}h ${mins}m ago`;
}

export function KitchenBoard({
  orders,
  profile,
}: {
  orders: OrderRecord[];
  profile: UserProfile;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"active" | OrderStatus>("active");
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const canConfirmPending = hasPermission(profile, "order_confirm");

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleTabs = useMemo(() => {
    if (canConfirmPending) {
      return [
        { key: "active" as const, label: "Kitchen queue" },
        { key: "pending" as const, label: "Awaiting reception" },
        ...filterTabs.slice(1),
      ];
    }
    return filterTabs;
  }, [canConfirmPending]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("kitchen-orders-queue")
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

  const visibleOrders = useMemo(() => {
    if (filter === "active") {
      return orders.filter(
        (order) =>
          order.status !== "pending" &&
          order.status !== "completed" &&
          order.status !== "cancelled",
      );
    }
    return orders.filter((order) => order.status === filter);
  }, [orders, filter]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" aria-label="Filter kitchen orders">
        {visibleTabs.map((tab) => {
          const active = filter === tab.key;
          const count =
            tab.key === "active"
              ? orders.filter(
                  (o) =>
                    o.status !== "pending" &&
                    o.status !== "completed" &&
                    o.status !== "cancelled",
                ).length
              : orders.filter((o) => o.status === tab.key).length;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-white text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-black/10 px-2 py-0.5 text-[10px]">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {visibleOrders.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleOrders.map((order) => {
            const orderAction = nextOrderStage[order.status];
            const canAdvanceOrder = orderAction
              ? hasPermission(profile, orderAction.permission)
              : false;
            const elapsedMins = getElapsedMinutes(order.created_at, nowMs);
            const isActivePrep =
              order.status === "accepted" || order.status === "preparing";
            const urgencyBorder =
              isActivePrep && elapsedMins >= 25
                ? "border-rose-400 ring-1 ring-rose-200"
                : isActivePrep && elapsedMins >= 15
                  ? "border-amber-400 ring-1 ring-amber-200"
                  : "border-border";

            return (
              <article
                key={order.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${urgencyBorder}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-bold tracking-tight text-primary">
                        {/^table\s+/i.test(order.table_number)
                          ? order.table_number
                          : `Table ${order.table_number}`}
                      </p>
                      <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono font-semibold text-primary">
                          {order.order_ref}
                        </span>
                        <span>·</span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            isActivePrep && elapsedMins >= 25
                              ? "font-semibold text-rose-700"
                              : isActivePrep && elapsedMins >= 15
                                ? "font-semibold text-amber-700"
                                : ""
                          }`}
                        >
                          <Clock3 aria-hidden="true" size={12} />
                          {formatElapsed(order.created_at, nowMs)}
                        </span>
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${orderStatusBadgeStyles[order.status]}`}
                    >
                      {orderStatusLabels[order.status]}
                    </span>
                  </div>

                  <ul className="mt-4 divide-y divide-border text-sm">
                    {order.items.map((item) => {
                      const itemAction = nextOrderStage[item.item_status];
                      const canAdvanceItem = itemAction
                        ? hasPermission(profile, itemAction.permission)
                        : false;

                      return (
                        <li key={item.id} className="space-y-1.5 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-secondary text-xs font-bold text-primary">
                                {item.quantity}
                              </span>
                              <span className="truncate font-medium">
                                {item.item_name_snapshot}
                              </span>
                            </div>
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${orderStatusBadgeStyles[item.item_status]}`}
                            >
                              {orderStatusLabels[item.item_status]}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 pl-8">
                            {item.serve_timing === "later" ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                Serve later
                              </span>
                            ) : (
                              <span />
                            )}

                            {itemAction && canAdvanceItem ? (
                              <button
                                type="button"
                                disabled={updatingKey === item.id}
                                onClick={() =>
                                  advanceItem(item.id, itemAction.next)
                                }
                                className="rounded-lg border border-border bg-secondary/60 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-secondary disabled:opacity-60"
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
                    <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
                      Note: {order.notes}
                    </p>
                  ) : null}
                </div>

                {orderAction && canAdvanceOrder ? (
                  <button
                    type="button"
                    disabled={updatingKey === order.id}
                    onClick={() => advanceOrder(order.id, orderAction.next)}
                    className="mt-5 h-10 w-full rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                  >
                    {updatingKey === order.id
                      ? "Updating..."
                      : orderAction.orderLabel}
                  </button>
                ) : orderAction ? (
                  <p className="mt-5 rounded-xl bg-secondary/60 px-3 py-2 text-center text-xs text-muted-foreground">
                    Waiting on assigned staff stage
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-white p-12 text-center">
          <ChefHat
            aria-hidden="true"
            size={32}
            className="mx-auto text-muted-foreground"
          />
          <p className="mt-3 font-medium">No orders in this queue</p>
          <p className="mt-1 text-sm text-muted-foreground">
            New customer orders will appear here automatically in real time.
          </p>
        </div>
      )}
    </div>
  );
}
