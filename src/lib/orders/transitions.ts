import type { AppPermission } from "@/lib/auth/roles";
import type { OrderStatus } from "@/lib/orders/types";

export const nextOrderStage: Partial<
  Record<
    OrderStatus,
    {
      next: OrderStatus;
      orderLabel: string;
      itemLabel: string;
      permission: AppPermission;
    }
  >
> = {
  pending: {
    next: "accepted",
    orderLabel: "Confirm & send all to kitchen",
    itemLabel: "Confirm",
    permission: "order_confirm",
  },
  accepted: {
    next: "preparing",
    orderLabel: "Start preparing all",
    itemLabel: "Prepare",
    permission: "order_prepare",
  },
  preparing: {
    next: "ready",
    orderLabel: "Mark all ready",
    itemLabel: "Ready",
    permission: "order_ready",
  },
  ready: {
    next: "served",
    orderLabel: "Mark all served",
    itemLabel: "Serve",
    permission: "order_serve",
  },
  served: {
    next: "completed",
    orderLabel: "Complete & release table",
    itemLabel: "Complete",
    permission: "order_complete",
  },
};

export const orderStatusLabels: Record<OrderStatus, string> = {
  pending: "Awaiting reception",
  accepted: "Sent to kitchen",
  preparing: "Preparing",
  ready: "Ready to serve",
  served: "Served",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const orderStatusBadgeStyles: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-900 border-amber-300",
  accepted: "bg-sky-100 text-sky-900 border-sky-300",
  preparing: "bg-indigo-100 text-indigo-900 border-indigo-300",
  ready: "bg-emerald-100 text-emerald-900 border-emerald-300",
  served: "bg-teal-100 text-teal-900 border-teal-300",
  completed: "bg-secondary text-muted-foreground border-border",
  cancelled: "bg-rose-100 text-rose-900 border-rose-300",
};
