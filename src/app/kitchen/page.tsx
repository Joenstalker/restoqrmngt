import { KitchenBoard } from "@/components/kitchen/kitchen-board";
import { requirePermission } from "@/lib/auth/server";
import { getKitchenOrders } from "@/lib/orders/queries";

export default async function KitchenPage() {
  await requirePermission("view_kitchen");
  const orders = await getKitchenOrders();

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Kitchen display</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Incoming order queue
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Accept and advance incoming table orders in real time.
        </p>
      </header>
      <KitchenBoard orders={orders} />
    </div>
  );
}
