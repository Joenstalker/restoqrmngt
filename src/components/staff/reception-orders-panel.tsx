"use client";

import {
  Banknote,
  BellRing,
  Check,
  Clock3,
  FileDown,
  Printer,
  Receipt,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { hasPermission, type UserProfile } from "@/lib/auth/roles";
import type { RestaurantSettings } from "@/lib/menu/types";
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

export type SessionPaymentSummary = {
  dining_session_id: string;
  method: "cash" | "card" | "gcash";
  amount_due_snapshot: number;
  amount_received: number;
  change_given: number;
  reference_number: string | null;
  recorded_at: string;
};

type GeneratedReceipt = {
  orderRef: string;
  tableLabel: string;
  items: OrderRecord["items"];
  subtotal: number;
  serviceCharge: number;
  totalDue: number;
  payment: SessionPaymentSummary;
  cashierName: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function ReceptionOrdersPanel({
  orders,
  profile,
  paidPayments = [],
  settings,
}: {
  orders: OrderRecord[];
  profile: UserProfile;
  paidPayments?: SessionPaymentSummary[];
  settings: RestaurantSettings;
}) {
  const router = useRouter();
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<GeneratedReceipt | null>(null);

  const paymentBySession = new Map(
    paidPayments.map((payment) => [payment.dining_session_id, payment]),
  );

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
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payments",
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

  function openPrintableReceipt(targetReceipt: GeneratedReceipt, mode: "thermal" | "pdf") {
    const popup = window.open("", "_blank", "width=460,height=720");
    if (!popup) {
      void Swal.fire({
        icon: "info",
        title: "Allow popups",
        text: "Enable popups in your browser to print or save the receipt PDF.",
      });
      return;
    }

    const isThermal = mode === "thermal";
    const rowsHtml = targetReceipt.items
      .map(
        (item) => `
          <tr>
            <td style="padding:4px 0;">${item.quantity}x ${escapeHtml(item.item_name_snapshot)}</td>
            <td style="padding:4px 0;text-align:right;font-family:monospace;">${escapeHtml(pesoFormatter.format(item.line_subtotal))}</td>
          </tr>
        `,
      )
      .join("");

    popup.document.write(`<!doctype html>
<html>
  <head>
    <title>Receipt - ${escapeHtml(targetReceipt.orderRef)}</title>
    <style>
      @page { size: ${isThermal ? "80mm auto" : "A4"}; margin: ${isThermal ? "4mm" : "16mm"}; }
      body {
        font-family: ${isThermal ? "ui-monospace, SFMono-Regular, Menlo, monospace" : "Arial, sans-serif"};
        color: #111827;
        margin: 0 auto;
        padding: ${isThermal ? "6px" : "24px"};
        max-width: ${isThermal ? "72mm" : "560px"};
        font-size: ${isThermal ? "12px" : "14px"};
      }
      .center { text-align: center; }
      .muted { color: #4b5563; font-size: ${isThermal ? "11px" : "12px"}; }
      .divider { border-top: 1px dashed #9ca3af; margin: 10px 0; }
      table { width: 100%; border-collapse: collapse; }
      .total { font-weight: 700; font-size: ${isThermal ? "14px" : "16px"}; }
    </style>
  </head>
  <body>
    <div class="center">
      <div style="font-weight:700;font-size:${isThermal ? "15px" : "20px"};">${escapeHtml(settings.restaurant_name)}</div>
      <div class="muted">${escapeHtml(settings.address)}</div>
      ${settings.contact_phone ? `<div class="muted">${escapeHtml(settings.contact_phone)}</div>` : ""}
    </div>
    <div class="divider"></div>
    <div><strong>${escapeHtml(targetReceipt.tableLabel)}</strong></div>
    <div class="muted">Ref#: ${escapeHtml(targetReceipt.payment.reference_number || targetReceipt.orderRef)}</div>
    <div class="muted">Date: ${escapeHtml(new Date(targetReceipt.payment.recorded_at).toLocaleString())}</div>
    <div class="muted">Cashier: ${escapeHtml(targetReceipt.cashierName)}</div>
    <div class="divider"></div>
    <table>${rowsHtml}</table>
    <div class="divider"></div>
    <table>
      <tr><td>Subtotal</td><td style="text-align:right;font-family:monospace;">${escapeHtml(pesoFormatter.format(targetReceipt.subtotal))}</td></tr>
      ${
        targetReceipt.serviceCharge > 0
          ? `<tr><td>Service charge</td><td style="text-align:right;font-family:monospace;">${escapeHtml(pesoFormatter.format(targetReceipt.serviceCharge))}</td></tr>`
          : ""
      }
      <tr class="total"><td style="padding-top:6px;">TOTAL</td><td style="padding-top:6px;text-align:right;font-family:monospace;">${escapeHtml(pesoFormatter.format(targetReceipt.totalDue))}</td></tr>
      <tr><td style="padding-top:6px;">Method</td><td style="padding-top:6px;text-align:right;text-transform:uppercase;">${escapeHtml(targetReceipt.payment.method)}</td></tr>
      <tr><td>Received</td><td style="text-align:right;font-family:monospace;">${escapeHtml(pesoFormatter.format(targetReceipt.payment.amount_received))}</td></tr>
      <tr><td>Change</td><td style="text-align:right;font-family:monospace;">${escapeHtml(pesoFormatter.format(targetReceipt.payment.change_given))}</td></tr>
    </table>
    <div class="divider"></div>
    <div class="center muted">Thank you for dining with us!</div>
    <script>window.onload = function() { window.print(); };</script>
  </body>
</html>`);
    popup.document.close();
  }

  function buildReceiptForOrder(
    order: OrderRecord,
    payment: SessionPaymentSummary,
  ): GeneratedReceipt {
    const sessionOrders = orders.filter(
      (item) => item.dining_session_id === order.dining_session_id,
    );
    const items = sessionOrders.flatMap((o) => o.items);
    const subtotal = sessionOrders.reduce((sum, o) => sum + o.total, 0);
    const serviceCharge = Math.max(0, payment.amount_due_snapshot - subtotal);
    const refs = sessionOrders.map((o) => o.order_ref).join(", ");
    const tableLabel = /^table\s+/i.test(order.table_number)
      ? order.table_number
      : `Table ${order.table_number}`;

    return {
      orderRef: refs || order.order_ref,
      tableLabel,
      items,
      subtotal,
      serviceCharge,
      totalDue: payment.amount_due_snapshot,
      payment,
      cashierName: profile.full_name,
    };
  }

  async function advanceOrder(order: OrderRecord, nextStatus: OrderStatus) {
    const payment = paymentBySession.get(order.dining_session_id);
    if (nextStatus === "completed" && !payment) {
      await Swal.fire({
        icon: "warning",
        title: "Payment required first",
        text: "Please record Cash or Card payment before completing and releasing this table.",
      });
      return;
    }

    setUpdatingKey(order.id);
    const supabase = createClient();
    const { error } = await supabase.rpc("update_order_status", {
      p_order_id: order.id,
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

    if (nextStatus === "completed" && payment) {
      setReceipt(buildReceiptForOrder(order, payment));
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
    const sessionOrders = orders.filter(
      (item) => item.dining_session_id === order.dining_session_id,
    );
    const sessionSubtotal = sessionOrders.reduce(
      (sum, item) => sum + item.total,
      0,
    );
    const serviceCharge =
      sessionSubtotal === 0 || settings.service_charge_type === "none"
        ? 0
        : settings.service_charge_type === "percentage"
          ? Math.round(
              sessionSubtotal * (settings.service_charge_value / 100) * 100,
            ) / 100
          : settings.service_charge_value;
    const totalDue = sessionSubtotal + serviceCharge;
    const autoRef = sessionOrders.map((o) => o.order_ref).join(", ") || order.order_ref;

    const { value: formValues } = await Swal.fire<{
      method: "cash" | "card";
      received: number;
      reference: string;
    }>({
      title: `Record payment · ${order.table_number}`,
      html: `
        <div class="space-y-3 text-left text-sm">
          <div class="rounded-lg bg-slate-800/70 px-3 py-2 text-xs">
            Order Ref#: <strong class="font-mono">${escapeHtml(autoRef)}</strong>
          </div>
          <p>Subtotal: <strong>${escapeHtml(pesoFormatter.format(sessionSubtotal))}</strong>${
            serviceCharge > 0
              ? ` · Service charge: <strong>${escapeHtml(pesoFormatter.format(serviceCharge))}</strong>`
              : ""
          }</p>
          <p>Total due: <strong class="text-base">${escapeHtml(pesoFormatter.format(totalDue))}</strong></p>
          <label class="block">
            <span class="block text-xs font-semibold mb-1">Payment method</span>
            <select id="pay-method" class="w-full rounded-lg border px-3 py-2 bg-slate-900 text-white">
              <option value="cash">Cash</option>
              <option value="card">Card</option>
            </select>
          </label>
          <label class="block">
            <span class="block text-xs font-semibold mb-1">Amount received (PHP)</span>
            <input id="pay-amount" type="number" step="0.01" min="${totalDue}" value="${totalDue.toFixed(2)}" class="w-full rounded-lg border px-3 py-2" />
          </label>
          <label class="block">
            <span class="block text-xs font-semibold mb-1">Payment Ref# (auto-linked)</span>
            <input id="pay-ref" type="text" value="${escapeHtml(autoRef)}" class="w-full rounded-lg border px-3 py-2 font-mono" />
          </label>
          <p class="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
            Confirming payment will complete this session&apos;s orders, end the customer&apos;s session, and auto-release ${escapeHtml(order.table_number)} for the next guest.
          </p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: "Confirm & release table",
      preConfirm: () => {
        const method = (
          document.getElementById("pay-method") as HTMLSelectElement
        ).value as "cash" | "card";
        const received = Number(
          (document.getElementById("pay-amount") as HTMLInputElement).value,
        );
        const reference = (
          document.getElementById("pay-ref") as HTMLInputElement
        ).value.trim();

        if (!received || received < totalDue) {
          Swal.showValidationMessage(
            `Enter at least ${pesoFormatter.format(totalDue)}.`,
          );
          return false;
        }
        return { method, received, reference: reference || autoRef };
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
      p_reference_number: formValues.reference,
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

    const recordedPayment: SessionPaymentSummary = {
      dining_session_id: order.dining_session_id,
      method: formValues.method,
      amount_due_snapshot: totalDue,
      amount_received: formValues.received,
      change_given: Math.max(0, Math.round((formValues.received - totalDue) * 100) / 100),
      reference_number: formValues.reference,
      recorded_at: new Date().toISOString(),
    };

    setReceipt(buildReceiptForOrder(order, recordedPayment));

    await Swal.fire({
      icon: "success",
      title: `Payment complete (${formValues.method.toUpperCase()})`,
      text: `Ref#: ${formValues.reference} · Session closed and table released for the next guest.`,
      timer: 1800,
      showConfirmButton: false,
    });
    router.refresh();
  }

  async function advanceItem(
    order: OrderRecord,
    itemId: string,
    nextStatus: OrderStatus,
  ) {
    const payment = paymentBySession.get(order.dining_session_id);
    if (nextStatus === "completed" && !payment) {
      await Swal.fire({
        icon: "warning",
        title: "Payment required first",
        text: "Please record Cash or Card payment before completing this order.",
      });
      return;
    }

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
              Confirm incoming orders and record Cash/Card payment to complete the session, print the receipt, and auto-release the table.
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
            const sessionPayment = paymentBySession.get(order.dining_session_id);
            const blockedByPayment =
              orderAction?.next === "completed" && !sessionPayment;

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
                      const itemBlockedByPayment =
                        itemAction?.next === "completed" && !sessionPayment;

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

                            {itemAction && canAdvanceItem && !itemBlockedByPayment ? (
                              <button
                                type="button"
                                disabled={updatingKey === item.id}
                                onClick={() =>
                                  advanceItem(order, item.id, itemAction.next)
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

                  {sessionPayment ? (
                    <div className="flex items-center justify-between rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                      <span>Paid ({sessionPayment.method.toUpperCase()})</span>
                      <span className="font-mono text-[11px]">
                        {sessionPayment.reference_number || order.order_ref}
                      </span>
                    </div>
                  ) : hasPermission(profile, "order_payment") ||
                    hasPermission(profile, "manage_tables") ? (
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
                      disabled={
                        updatingKey === order.id || blockedByPayment
                      }
                      onClick={() => advanceOrder(order, orderAction.next)}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#263d32] px-4 text-sm font-semibold text-white transition hover:bg-[#385746] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Check aria-hidden="true" size={16} />
                      {blockedByPayment
                        ? "Pay first to complete"
                        : updatingKey === order.id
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

      {receipt ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Customer receipt"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-dashed border-border pb-4">
              <div className="flex items-center gap-2.5">
                <Receipt aria-hidden="true" size={20} className="text-primary" />
                <div>
                  <h3 className="text-base font-bold text-[#263d32]">
                    {settings.restaurant_name} — Receipt
                  </h3>
                  <p className="font-mono text-xs text-muted-foreground">
                    {receipt.tableLabel} · Ref#{" "}
                    {receipt.payment.reference_number || receipt.orderRef}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                aria-label="Close receipt"
                className="grid size-8 place-items-center rounded-full hover:bg-secondary"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>

            <div className="mt-4 max-h-60 space-y-1.5 overflow-y-auto font-mono text-xs">
              {receipt.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-3">
                  <span>
                    {item.quantity}x {item.item_name_snapshot}
                  </span>
                  <span>{pesoFormatter.format(item.line_subtotal)}</span>
                </div>
              ))}
            </div>

            <dl className="mt-4 space-y-1.5 border-t border-dashed border-border pt-3 font-mono text-xs">
              <div className="flex justify-between text-muted-foreground">
                <dt>Subtotal</dt>
                <dd>{pesoFormatter.format(receipt.subtotal)}</dd>
              </div>
              {receipt.serviceCharge > 0 ? (
                <div className="flex justify-between text-muted-foreground">
                  <dt>Service charge</dt>
                  <dd>{pesoFormatter.format(receipt.serviceCharge)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between text-sm font-bold text-[#263d32]">
                <dt>TOTAL</dt>
                <dd>{pesoFormatter.format(receipt.totalDue)}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Paid ({receipt.payment.method.toUpperCase()})</dt>
                <dd>{pesoFormatter.format(receipt.payment.amount_received)}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Change</dt>
                <dd>{pesoFormatter.format(receipt.payment.change_given)}</dd>
              </div>
            </dl>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => openPrintableReceipt(receipt, "thermal")}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#263d32] px-3 text-xs font-semibold text-white hover:bg-[#385746]"
              >
                <Printer aria-hidden="true" size={15} />
                Thermal Print (80mm)
              </button>
              <button
                type="button"
                onClick={() => openPrintableReceipt(receipt, "pdf")}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-[#263d32] hover:bg-secondary"
              >
                <FileDown aria-hidden="true" size={15} />
                Digital PDF
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
