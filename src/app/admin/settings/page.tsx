import { RestaurantSettingsForm } from "@/components/admin/restaurant-settings-form";
import { requirePermission } from "@/lib/auth/server";
import { getRestaurantSettings } from "@/lib/menu/queries";

export default async function AdminSettingsPage() {
  const profile = await requirePermission("manage_settings");
  const settings = await getRestaurantSettings();

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Configuration</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Restaurant settings
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Update public restaurant details, logo, operating days and hours, landing page copy, customer guide, and service-charge rules.
        </p>
      </header>
      <RestaurantSettingsForm settings={settings} userId={profile.id} />
    </div>
  );
}
