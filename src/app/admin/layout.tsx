import { DashboardShell } from "@/components/auth/dashboard-shell";
import { appRoles } from "@/lib/auth/roles";
import { requireStaffRole } from "@/lib/auth/server";

export const instant = false;

export default async function AdminLayout({
  children,
}: LayoutProps<"/admin">) {
  const profile = await requireStaffRole(appRoles);
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}
