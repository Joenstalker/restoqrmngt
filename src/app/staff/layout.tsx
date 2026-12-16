import { DashboardShell } from "@/components/auth/dashboard-shell";
import { requirePermission } from "@/lib/auth/server";

export const instant = false;

export default async function StaffLayout({
  children,
}: LayoutProps<"/staff">) {
  const profile = await requirePermission("manage_tables");
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}
