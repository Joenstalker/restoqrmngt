import { DashboardContentSkeleton } from "@/components/system/brand-loader";

export default function StaffLoading() {
  return (
    <DashboardContentSkeleton
      label="Loading Reception desk"
      sublabel="Syncing dining tables and active orders..."
    />
  );
}
