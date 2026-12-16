import { DashboardShell } from "@/components/auth/dashboard-shell";
import { requirePermission } from "@/lib/auth/server";

export const instant = false;

export default async function KitchenLayout({
  children,
}: LayoutProps<"/kitchen">) {
  const profile = await requirePermission("view_kitchen");
  return <DashboardShell profile={profile}>{children}</DashboardShell>;
}
