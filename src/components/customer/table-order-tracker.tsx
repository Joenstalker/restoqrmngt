"use client";

import { CheckCircle2, Clock3, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { orderStatuses, type OrderRecord, type OrderStatus } from "@/lib/orders/types";
import { createClient } from "@/lib/supabase/browser";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

const statusLabels: Record<OrderStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  completed: "Completed",
};

const statusBadgeStyles: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-900",
  accepted: "bg-sky-100 text-sky-900",
  preparing: "bg-indigo-100 text-indigo-900",
  ready: "bg-emerald-100 text-emerald-900",
  served: "bg-teal-100 text-teal-900",
  completed: "bg-secondary text-muted-foreground",
};

export function TableOrderTracker({
  sessionId,
  tableNumber,
  orders,
}: {
  sessionId: string;
  tableNumber: string;
  orders: OrderRecord[];
}) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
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
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [sessionId, router]);

  const sessionSubtotal = orders.reduce((sum, order) => sum + order.total, 0);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-white p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            <CheckCircle2 aria-hidden="true" size={14} />
            Active session · Table {tableNumber}
          </span>
          <p className="mt-2 text-sm text-muted-foreground">
            Orders placed by any joined device at Table {tableNumber} appear here live.
          </p>
        </div>

        <Link
          href="/menu"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#263d32] px-5 text-sm font-medium text-white hover:bg-[#385746]"
        >
          <UtensilsCrossed aria-hidden="true" size={15} />
          Browse menu &amp; order
        </Link>
      </section>

      {orders.length > 0 ? (
        <div className="space-y-4">
          {orders.map((order) => {
            const currentStep = orderStatuses.indexOf(order.status);

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-border bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock3 aria-hidden="true" size={14} />
                    <span>
                      Placed{" "}
                      {new Date(order.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeStyles[order.status]}`}
                  >
                    {statusLabels[order.status]}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-6 gap-1.5" aria-label="Order progress">
                  {orderStatuses.map((step, index) => (
                    <div key={step} className="space-y-1">
                      <div
                        className={`h-1.5 rounded-full ${
                          index <= currentStep ? "bg-[#263d32]" : "bg-secondary"
                        }`}
                      />
                      <p className="hidden text-[10px] text-muted-foreground sm:block">
                        {statusLabels[step]}
                      </p>
                    </div>
                  ))}
                </div>

                <ul className="mt-4 divide-y divide-border text-sm">
                  {order.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-4 py-2.5"
                    >
                      <span>
                        <span className="font-semibold text-[#263d32]">
                          {item.quantity}×
                        </span>{" "}
                        {item.item_name_snapshot}
                      </span>
                      <span className="font-medium">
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

                <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-sm font-semibold text-[#263d32]">
                  <span>Order total</span>
                  <span>{pesoFormatter.format(order.total)}</span>
                </div>
              </article>
            );
          })}

          <div className="flex items-center justify-between rounded-2xl border border-border bg-white p-5 font-semibold text-[#263d32]">
            <span>Running session subtotal</span>
            <span className="text-lg">{pesoFormatter.format(sessionSubtotal)}</span>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center">
          <UtensilsCrossed
            aria-hidden="true"
            size={28}
            className="mx-auto text-muted-foreground"
          />
          <p className="mt-3 font-medium">No orders placed yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Open the menu, add dishes to your order, and tap Place Order to send them to the kitchen.
          </p>
        </div>
      )}
    </div>
  );
}
