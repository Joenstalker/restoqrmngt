import { DashboardContentSkeleton } from "@/components/system/brand-loader";

export default function KitchenLoading() {
  return (
    <DashboardContentSkeleton
      label="Loading Kitchen display"
      sublabel="Syncing live order tickets..."
    />
  );
}
