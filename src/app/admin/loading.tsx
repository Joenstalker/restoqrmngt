import { DashboardContentSkeleton } from "@/components/system/brand-loader";

export default function AdminLoading() {
  return (
    <DashboardContentSkeleton
      label="Loading dashboard"
      sublabel="Pulling together live restaurant metrics..."
    />
  );
}
