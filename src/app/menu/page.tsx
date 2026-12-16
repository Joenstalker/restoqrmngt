import { Suspense } from "react";
import CustomerMenuPreview from "@/components/customer-menu-preview";
import { TableQrAutoJoin } from "@/components/customer/table-qr-auto-join";
import {
  getMenuData,
  getPublicAvailableTables,
  getRestaurantSettings,
} from "@/lib/menu/queries";
import { getActiveGuestSession } from "@/lib/orders/queries";

async function DynamicMenu({
  searchParams,
}: {
  searchParams: Promise<{ table?: string | string[] }>;
}) {
  const params = await searchParams;
  const tablePublicCode =
    typeof params.table === "string" ? params.table : null;

  const [settings, menu, availableTables, activeSession] = await Promise.all([
    getRestaurantSettings(),
    getMenuData({ includeInactive: false }),
    getPublicAvailableTables(),
    getActiveGuestSession(),
  ]);

  return (
    <>
      <TableQrAutoJoin tablePublicCode={tablePublicCode} />
      <CustomerMenuPreview
        settings={settings}
        categories={menu.categories}
        items={menu.items}
        availableTables={availableTables}
        activeSession={activeSession}
      />
    </>
  );
}

export default function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-[#faf9f5] text-sm text-muted-foreground">
          Loading menu...
        </div>
      }
    >
      <DynamicMenu searchParams={searchParams} />
    </Suspense>
  );
}
