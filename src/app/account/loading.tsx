import { DashboardContentSkeleton } from "@/components/system/brand-loader";

export default function AccountLoading() {
  return (
    <DashboardContentSkeleton
      label="Loading your account"
      sublabel="Preparing your profile settings..."
    />
  );
}
