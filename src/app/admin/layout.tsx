import { DashboardShell } from "@/components/auth/dashboard-shell";
import { requireStaffRole } from "@/lib/auth/server";

export const instant = false;

export default async function AdminLayout({
  children,
}: LayoutProps<"/admin">) {
  const profile = await requireStaffRole(["admin"]);
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}
