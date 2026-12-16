"use client";

import { BellRing, Check, Clock3 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import type { OrderRecord } from "@/lib/orders/types";
import { createClient } from "@/lib/supabase/browser";

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

export function ReceptionOrdersPanel({ orders }: { orders: OrderRecord[] }) {
  const router = useRouter();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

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

  async function confirmOrder(orderId: string) {
    setConfirmingId(orderId);
    const supabase = createClient();
    const { error } = await supabase.rpc("update_order_status", {
      p_order_id: orderId,
      p_next_status: "accepted",
    });
    setConfirmingId(null);

    if (error) {
      await Swal.fire({
        icon: "error",
        title: "Unable to confirm order",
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
              Incoming customer orders ({orders.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Confirm new table orders to forward them to the Kitchen Display.
            </p>
          </div>
        </div>
      </div>

      {orders.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {orders.map((order) => (
            <article
              key={order.id}
              className="flex flex-col justify-between rounded-2xl border border-amber-300/70 bg-amber-50/40 p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-base font-bold text-[#263d32]">
                    Table {order.table_number}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock3 aria-hidden="true" size={12} />
                    {new Date(order.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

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
                <button
                  type="button"
                  disabled={confirmingId === order.id}
                  onClick={() => confirmOrder(order.id)}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#263d32] px-4 text-sm font-semibold text-white transition hover:bg-[#385746] disabled:opacity-60"
                >
                  <Check aria-hidden="true" size={16} />
                  {confirmingId === order.id
                    ? "Sending to kitchen..."
                    : "Confirm & send to kitchen"}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border bg-secondary/40 px-4 py-6 text-center text-sm text-muted-foreground">
          No pending customer orders waiting for confirmation.
        </p>
      )}
    </section>
  );
}
