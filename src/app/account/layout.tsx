import { DashboardShell } from "@/components/auth/dashboard-shell";
import { appRoles } from "@/lib/auth/roles";
import { requireStaffRole } from "@/lib/auth/server";

export const instant = false;

export default async function AccountLayout({
  children,
}: LayoutProps<"/account">) {
  const profile = await requireStaffRole(appRoles);
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}
