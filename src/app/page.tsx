import type { Metadata } from "next";
import { Suspense } from "react";
import CustomerMenuPreview from "@/components/customer-menu-preview";
import { MenuLoadingSkeleton } from "@/components/customer/menu-loading-skeleton";
import {
  getMenuData,
  getPublicAvailableTables,
  getRestaurantSettings,
} from "@/lib/menu/queries";
import { getActiveGuestSession } from "@/lib/orders/queries";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getRestaurantSettings();
  return {
    title: `${settings.restaurant_name} | Digital Menu`,
    description: settings.hero_description || settings.tagline,
    openGraph: {
      title: `${settings.restaurant_name} | Digital Menu`,
      description: settings.hero_description || settings.tagline,
      ...(settings.logo_url ? { images: [settings.logo_url] } : {}),
    },
  };
}

async function DynamicCustomerMenu() {
  const [settings, menu, availableTables, activeSession] = await Promise.all([
    getRestaurantSettings(),
    getMenuData({ includeInactive: false }),
    getPublicAvailableTables(),
    getActiveGuestSession(),
  ]);

  return (
    <CustomerMenuPreview
      settings={settings}
      categories={menu.categories}
      items={menu.items}
      availableTables={availableTables}
      activeSession={activeSession}
    />
  );
}

export default function Home() {
  return (
    <Suspense fallback={<MenuLoadingSkeleton />}>
      <DynamicCustomerMenu />
    </Suspense>
  );
}
