import Link from "next/link";
import { TableOrderTracker } from "@/components/customer/table-order-tracker";
import { SiteFooter } from "@/components/system/site-footer";
import { getRestaurantSettings } from "@/lib/menu/queries";
import { getActiveGuestSession, getSessionOrders } from "@/lib/orders/queries";

export const instant = false;

export default async function CustomerTablePage() {
  const [activeSession, settings] = await Promise.all([
    getActiveGuestSession(),
    getRestaurantSettings(),
  ]);
  const orders = activeSession
    ? await getSessionOrders(activeSession.sessionId, activeSession.tableNumber)
    : [];

  return (
    <div className="flex min-h-screen flex-col">
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12 sm:px-8">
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
              No active dining session is linked to this device. Scan the printed QR
              code on your table to start ordering.
            </p>
          </div>
        ) : (
          <TableOrderTracker
            sessionId={activeSession.sessionId}
            tableNumber={activeSession.tableNumber}
            orders={orders}
            settings={settings}
          />
        )}
      </div>
      </main>
      <SiteFooter restaurantName={settings.restaurant_name} />
    </div>
  );
}
