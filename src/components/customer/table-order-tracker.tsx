"use client";

import {
  Banknote,
  CheckCircle2,
  Clock3,
  CreditCard,
  Receipt,
  Smartphone,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import type { RestaurantSettings } from "@/lib/menu/types";
import {
  orderStatusBadgeStyles,
  orderStatusLabels,
} from "@/lib/orders/transitions";
import { orderStatuses, type OrderRecord } from "@/lib/orders/types";
import { createClient } from "@/lib/supabase/browser";

function formatTableLabel(tableNumber: string): string {
  const trimmed = tableNumber.trim();
  return /^table\s+/i.test(trimmed) ? trimmed : `Table ${trimmed}`;
}

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

export function TableOrderTracker({
  sessionId,
  tableNumber,
  orders,
  settings,
}: {
  sessionId: string;
  tableNumber: string;
  orders: OrderRecord[];
  settings: RestaurantSettings;
}) {
  const router = useRouter();
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [sessionEnded, setSessionEnded] = useState(false);

  const billableOrders = orders.filter((order) => order.status !== "cancelled");
  const allOrdersCompleted =
    billableOrders.length > 0 &&
    billableOrders.every((order) => order.status === "completed");

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    // Also poll the session directly because RLS revokes SELECT access in the same
    // transaction that closes the session, which prevents Postgres Realtime from
    // delivering the final UPDATE event to the revoked guest device.
    async function checkSessionActive() {
      if (!active || document.visibilityState !== "visible") {
        return;
      }
      const { data, error } = await supabase
        .from("dining_sessions")
        .select("status")
        .eq("id", sessionId)
        .maybeSingle();

      if (!active || error) {
        return;
      }

      if (!data || data.status !== "active") {
        setSessionEnded(true);
        router.refresh();
      }
    }

    const channel = supabase
      .channel(`table-orders-${sessionId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `dining_session_id=eq.${sessionId}`,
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
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "dining_sessions",
          filter: `id=eq.${sessionId}`,
        },
        (payload) => {
          const nextStatus = (payload.new as { status?: string } | null)?.status;
          if (nextStatus === "closed") {
            setSessionEnded(true);
          }
          router.refresh();
        },
      )
      .subscribe();

    const intervalId = window.setInterval(() => {
      void checkSessionActive();
    }, 5000);

    // Refresh when a customer returns to the tab or unlocks their phone (iOS Safari suspends WebSockets).
    function handleVisibilityOrFocus() {
      if (document.visibilityState === "visible") {
        void checkSessionActive();
        router.refresh();
      }
    }
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      void supabase.removeChannel(channel);
    };
  }, [sessionId, router]);

  if (sessionEnded || allOrdersCompleted) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-xs">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-800">
          <CheckCircle2 aria-hidden="true" size={28} />
        </span>
        <h2 className="mt-4 text-xl font-semibold text-[#263d32]">
          Thank you for dining with us!
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Payment has been completed and your session at{" "}
          <strong>{formatTableLabel(tableNumber)}</strong> has ended. The table is now
          available for the next guest.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/menu"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#263d32] px-5 text-sm font-medium text-white hover:bg-[#385746]"
          >
            <UtensilsCrossed aria-hidden="true" size={15} />
            Browse menu
          </Link>
        </div>
      </section>
    );
  }
  const subtotal = billableOrders.reduce((sum, order) => sum + order.total, 0);
  const progressSteps = orderStatuses.filter((step) => step !== "cancelled");
  const serviceCharge =
    subtotal === 0 || settings.service_charge_type === "none"
      ? 0
      : settings.service_charge_type === "percentage"
        ? Math.round(subtotal * (settings.service_charge_value / 100) * 100) / 100
        : settings.service_charge_value;
  const grandTotal = subtotal + serviceCharge;

  async function cancelPendingOrder(order: OrderRecord) {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: `Cancel ${order.order_ref}?`,
      text: "This order has not been confirmed by reception yet.",
      showCancelButton: true,
      confirmButtonText: "Yes, cancel order",
      cancelButtonText: "Keep order",
    });
    if (!confirmation.isConfirmed) {
      return;
    }

    setCancellingId(order.id);
    const supabase = createClient();
    const { error } = await supabase.rpc("cancel_guest_order", {
      p_order_id: order.id,
    });
    setCancellingId(null);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to cancel order",
        text: error.message,
      });
      return;
    }

    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-white p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            <CheckCircle2 aria-hidden="true" size={14} />
            Active session · {formatTableLabel(tableNumber)}
          </span>
          <p className="mt-2 text-sm text-muted-foreground">
            Orders placed at {formatTableLabel(tableNumber)} update here automatically.
          </p>
        </div>

        <Link
          href="/menu"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#263d32] px-5 text-sm font-medium text-white hover:bg-[#385746]"
        >
          <UtensilsCrossed aria-hidden="true" size={15} />
          Add more items
        </Link>
      </section>

      {orders.length > 0 ? (
        <>
          <div className="space-y-4">
            {orders.map((order) => {
              const isCancelled = order.status === "cancelled";
              const currentStep = (progressSteps as readonly string[]).indexOf(
                order.status,
              );

              return (
                <article
                  key={order.id}
                  className={`rounded-2xl border bg-white p-5 ${
                    isCancelled ? "border-rose-300 bg-rose-50/30" : "border-border"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="rounded-md bg-secondary px-2 py-0.5 font-mono font-semibold text-[#263d32]">
                        {order.order_ref}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 aria-hidden="true" size={14} />
                        Placed{" "}
                        {new Date(order.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${orderStatusBadgeStyles[order.status]}`}
                      >
                        {orderStatusLabels[order.status]}
                      </span>
                      {order.status === "pending" ? (
                        <button
                          type="button"
                          disabled={cancellingId === order.id}
                          onClick={() => cancelPendingOrder(order)}
                          className="rounded-full border border-destructive/30 px-2.5 py-1 text-[11px] font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-60"
                        >
                          {cancellingId === order.id ? "Cancelling..." : "Cancel"}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {isCancelled ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                      <div>
                        <p className="font-semibold">
                          This order was cancelled
                        </p>
                        <p className="mt-0.5 text-xs text-rose-800">
                          {order.cancel_reason ||
                            "Cancelled before kitchen preparation. You can place a new order anytime."}
                        </p>
                      </div>
                      <Link
                        href="/menu"
                        className="inline-flex h-9 items-center rounded-full bg-[#263d32] px-4 text-xs font-semibold text-white hover:bg-[#385746]"
                      >
                        Order again
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-4 grid grid-cols-6 gap-1.5" aria-label="Order progress">
                      {progressSteps.map((step, index) => (
                        <div key={step} className="space-y-1">
                          <div
                            className={`h-1.5 rounded-full ${
                              index <= currentStep ? "bg-[#263d32]" : "bg-secondary"
                            }`}
                          />
                          <p className="hidden text-[10px] text-muted-foreground sm:block">
                            {orderStatusLabels[step]}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <ul className="mt-4 divide-y divide-border text-sm">
                    {order.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-4 py-2.5"
                      >
                        <div className="min-w-0">
                          <p>
                            <span className="font-semibold text-[#263d32]">
                              {item.quantity}×
                            </span>{" "}
                            {item.item_name_snapshot}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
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
                        </div>
                        <span className="shrink-0 font-medium">
                          {pesoFormatter.format(item.line_subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {order.notes ? (
                    <p className="mt-3 rounded-xl bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
                      Note: {order.notes}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>

          <section
            aria-label="Digital receipt"
            className="rounded-2xl border border-border bg-white p-6"
          >
            <div className="flex items-center justify-between gap-4 border-b border-dashed border-border pb-4">
              <div className="flex items-center gap-2.5">
                <Receipt aria-hidden="true" size={20} className="text-[#263d32]" />
                <div>
                  <h2 className="text-base font-semibold text-[#263d32]">
                    {settings.restaurant_name} — Receipt
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {formatTableLabel(tableNumber)} · Session #{sessionId.slice(0, 8).toUpperCase()}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                {billableOrders.length}{" "}
                {billableOrders.length === 1 ? "order" : "orders"}
              </span>
            </div>

            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <dt>Food subtotal</dt>
                <dd>{pesoFormatter.format(subtotal)}</dd>
              </div>
              {serviceCharge > 0 ? (
                <div className="flex justify-between text-muted-foreground">
                  <dt>
                    Service charge
                    {settings.service_charge_type === "percentage"
                      ? ` (${settings.service_charge_value}%)`
                      : ""}
                  </dt>
                  <dd>{pesoFormatter.format(serviceCharge)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-border pt-3 text-base font-bold text-[#263d32]">
                <dt>Total due</dt>
                <dd>{pesoFormatter.format(grandTotal)}</dd>
              </div>
            </dl>

            <div className="mt-6 rounded-2xl border border-[#263d32]/15 bg-[#f5f4ee] p-4">
              <p className="text-xs font-semibold tracking-wider text-[#263d32] uppercase">
                How to pay
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                When you are ready to settle your bill, proceed to the Reception /
                Cashier counter with <strong>{formatTableLabel(tableNumber)}</strong> and choose:
              </p>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                <div className="flex items-center gap-3 rounded-xl bg-white p-3">
                  <Banknote aria-hidden="true" size={20} className="shrink-0 text-emerald-700" />
                  <div>
                    <p className="text-sm font-semibold text-[#1C1917]">Cash</p>
                    <p className="text-xs text-muted-foreground">
                      Pay at the counter or to your server
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-white p-3">
                  <CreditCard aria-hidden="true" size={20} className="shrink-0 text-[#D97706]" />
                  <div>
                    <p className="text-sm font-semibold text-[#1C1917]">Card</p>
                    <p className="text-xs text-muted-foreground">
                      Tap or swipe at Reception
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-white p-3">
                  <Smartphone aria-hidden="true" size={20} className="shrink-0 text-sky-600" />
                  <div>
                    <p className="text-sm font-semibold text-[#1C1917]">GCash</p>
                    <p className="text-xs text-muted-foreground">
                      Scan &amp; show reference at Reception
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center">
          <UtensilsCrossed
            aria-hidden="true"
            size={28}
            className="mx-auto text-muted-foreground"
          />
          <p className="mt-3 font-medium">No orders placed yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Open the menu, add dishes to your order, and tap Place Order to send them to reception.
          </p>
        </div>
      )}
    </div>
  );
}
