import { DashboardShell } from "@/components/auth/dashboard-shell";
import { requireStaffRole } from "@/lib/auth/server";

export const instant = false;

export default async function KitchenLayout({
  children,
}: LayoutProps<"/kitchen">) {
  const profile = await requireStaffRole(["admin", "kitchen"]);
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}
