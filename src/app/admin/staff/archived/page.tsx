import { StaffWorkspace } from "@/components/admin/staff-workspace";
import { loadStaffDirectory } from "@/lib/admin/staff-queries";
import { requirePermission } from "@/lib/auth/server";

export default async function AdminArchivedStaffPage() {
  await requirePermission("manage_staff");
  const { activeProfiles, archivedProfiles } = await loadStaffDirectory();

  return (
    <StaffWorkspace
      activeProfiles={activeProfiles}
      archivedProfiles={archivedProfiles}
      initialTab="archived"
    />
  );
}
