import { ArchivedStaffManager } from "@/components/admin/archived-staff-manager";
import { StaffNavTabs } from "@/components/admin/staff-nav-tabs";
import { loadStaffDirectory } from "@/lib/admin/staff-queries";
import { requirePermission } from "@/lib/auth/server";

export default async function AdminArchivedStaffPage() {
  await requirePermission("manage_staff");
  const { activeProfiles, archivedProfiles } = await loadStaffDirectory();

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-primary">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Archived staff
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Review deactivated staff accounts, restore access, or permanently delete accounts.
        </p>
      </header>

      <StaffNavTabs
        activeCount={activeProfiles.length}
        archivedCount={archivedProfiles.length}
      />

      <ArchivedStaffManager profiles={archivedProfiles} />
    </div>
  );
}
