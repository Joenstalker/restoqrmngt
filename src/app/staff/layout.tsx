import { DashboardShell } from "@/components/auth/dashboard-shell";
import { requireStaffRole } from "@/lib/auth/server";

export const instant = false;

export default async function StaffLayout({
  children,
}: LayoutProps<"/staff">) {
  const profile = await requireStaffRole(["admin", "staff"]);
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}
