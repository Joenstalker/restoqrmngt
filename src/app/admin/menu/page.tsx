import { MenuManager } from "@/components/admin/menu-manager";
import { menuAccessPermissions } from "@/lib/auth/roles";
import { requireAnyPermission } from "@/lib/auth/server";
import { getMenuData } from "@/lib/menu/queries";

export default async function AdminMenuPage() {
  const profile = await requireAnyPermission(menuAccessPermissions);
  const { categories, items } = await getMenuData({ includeInactive: true });

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Menu operations</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Menu &amp; category management
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Add categories, upload real dish photos, update prices, and control item availability.
        </p>
      </header>
      <MenuManager
        initialCategories={categories}
        initialItems={items}
        profile={profile}
      />
    </div>
  );
}
