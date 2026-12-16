import Link from "next/link";
import { TableOrderTracker } from "@/components/customer/table-order-tracker";
import { getActiveGuestSession, getSessionOrders } from "@/lib/orders/queries";

export const instant = false;

export default async function CustomerTablePage() {
  const activeSession = await getActiveGuestSession();
  const orders = activeSession
    ? await getSessionOrders(activeSession.sessionId, activeSession.tableNumber)
    : [];

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-12 sm:px-8">
      <Link className="text-sm font-medium text-primary hover:underline" href="/menu">
        Restaurant digital menu
      </Link>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">
        Your dining session
      </h1>
      <div className="mt-5">
        {!activeSession ? (
          <div className="rounded-2xl border border-border bg-white p-6 text-sm leading-6 text-muted-foreground">
            <p>
              No active dining session is linked to this device. Scan the session QR
              provided by restaurant staff to join your table and place orders.
            </p>
          </div>
        ) : (
          <TableOrderTracker
            sessionId={activeSession.sessionId}
            tableNumber={activeSession.tableNumber}
            orders={orders}
          />
        )}
      </div>
    </main>
  );
}
