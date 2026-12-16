export const orderStatuses = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "served",
  "completed",
  "cancelled",
] as const;

export type OrderStatus = (typeof orderStatuses)[number];

export type ActiveGuestSession = {
  sessionId: string;
  tableNumber: string;
};

export type ServeTiming = "now" | "later";

export type OrderItemSnapshot = {
  id: string;
  menu_item_id: string;
  item_name_snapshot: string;
  unit_price_snapshot: number;
  quantity: number;
  line_subtotal: number;
  serve_timing: ServeTiming;
  item_status: OrderStatus;
};

export type OrderRecord = {
  id: string;
  order_ref: string;
  dining_session_id: string;
  table_number: string;
  status: OrderStatus;
  notes: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItemSnapshot[];
  total: number;
};
