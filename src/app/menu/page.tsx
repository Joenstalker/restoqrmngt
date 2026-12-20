import type { Metadata } from "next";
import { Suspense } from "react";
import CustomerMenuPreview from "@/components/customer-menu-preview";
import { MenuLoadingSkeleton } from "@/components/customer/menu-loading-skeleton";
import { TableQrAutoJoin } from "@/components/customer/table-qr-auto-join";
import {
  getMenuData,
  getPublicAvailableTables,
  getRestaurantSettings,
} from "@/lib/menu/queries";
import { getActiveGuestSession } from "@/lib/orders/queries";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getRestaurantSettings();
  return {
    title: `${settings.restaurant_name} | Menu & Table Ordering`,
    description: settings.hero_description || settings.tagline,
    openGraph: {
      title: `${settings.restaurant_name} | Menu & Table Ordering`,
      description: settings.hero_description || settings.tagline,
      ...(settings.logo_url ? { images: [settings.logo_url] } : {}),
    },
  };
}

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
    <Suspense fallback={<MenuLoadingSkeleton />}>
      <DynamicMenu searchParams={searchParams} />
    </Suspense>
  );
}
