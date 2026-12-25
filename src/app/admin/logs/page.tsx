import { BarChart3 } from "lucide-react";
import Link from "next/link";
import { ActivityLogsViewer } from "@/components/admin/activity-logs-viewer";
import { requirePermission } from "@/lib/auth/server";
import { getActivityLogsData } from "@/lib/reports/queries";

export default async function AdminLogsPage() {
  await requirePermission("view_reports");
  const { activities, isTruncated } = await getActivityLogsData();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#D97706] uppercase">
            Audit trail
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#1C1917]">
            Activity logs
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Search and filter operational events by date, time window, category, action, details, or staff member.
          </p>
        </div>

        <Link
          href="/admin/reports"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[#EAE6DF] bg-white px-4 text-xs font-semibold text-[#1C1917] shadow-xs transition hover:-translate-y-0.5 hover:border-[#D97706]/50 hover:bg-[#FAF9F6]"
        >
          <BarChart3 aria-hidden="true" size={15} className="text-[#D97706]" />
          Open Sales Reports
        </Link>
      </header>

      <ActivityLogsViewer
        activities={activities}
        isTruncated={isTruncated}
      />
    </div>
  );
}
