import { Suspense } from "react";
import CustomerMenuPreview from "@/components/customer-menu-preview";
import {
  getMenuData,
  getPublicAvailableTables,
  getRestaurantSettings,
} from "@/lib/menu/queries";

async function DynamicCustomerMenu() {
  const [settings, menu, availableTables] = await Promise.all([
    getRestaurantSettings(),
    getMenuData({ includeInactive: false }),
    getPublicAvailableTables(),
  ]);

  return (
    <CustomerMenuPreview
      settings={settings}
      categories={menu.categories}
      items={menu.items}
      availableTables={availableTables}
    />
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-[#faf9f5] text-sm text-muted-foreground">
          Loading menu...
        </div>
      }
    >
      <DynamicCustomerMenu />
    </Suspense>
  );
}
