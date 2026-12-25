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
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12 sm:px-8">
      <Link className="text-sm font-medium text-primary hover:underline" href="/menu">
        Restaurant digital menu
      </Link>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">
        Your dining session
      </h1>
      <div className="mt-5">
        {!activeSession ? (
          <div className="space-y-4 rounded-2xl border border-border bg-white p-6 text-sm leading-6 text-muted-foreground">
            <p className="font-semibold text-foreground">
              No active dining session on this device
            </p>
            <p>
              If you just settled your bill, thank you for dining with us — your
              session has ended and the table has been released. To start a new
              order, scan the printed QR code on your table.
            </p>
            <Link
              href="/menu"
              className="inline-flex h-10 items-center rounded-full bg-[#263d32] px-5 text-sm font-medium text-white hover:bg-[#385746]"
            >
              Browse menu
            </Link>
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
