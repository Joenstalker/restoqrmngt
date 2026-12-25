import { ScrollText } from "lucide-react";
import Link from "next/link";
import { ReportsDashboard } from "@/components/admin/reports-dashboard";
import { requirePermission } from "@/lib/auth/server";
import { getReportsData } from "@/lib/reports/queries";

export type {
  ReportActivity,
  ReportOrderItem,
  ReportTransaction,
} from "@/lib/reports/queries";

export default async function AdminReportsPage() {
  await requirePermission("view_reports");
  const { transactions, orderItems } = await getReportsData();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#D97706] uppercase">
            Sales analytics
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#1C1917]">
            Sales reports &amp; transactions
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Live revenue trends, payment breakdown, top-selling dishes, and exportable transaction history.
          </p>
        </div>

        <Link
          href="/admin/logs"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[#EAE6DF] bg-white px-4 text-xs font-semibold text-[#1C1917] shadow-xs transition hover:-translate-y-0.5 hover:border-[#D97706]/50 hover:bg-[#FAF9F6]"
        >
          <ScrollText aria-hidden="true" size={15} className="text-[#D97706]" />
          Open Activity Logs
        </Link>
      </header>

      <ReportsDashboard transactions={transactions} orderItems={orderItems} />
    </div>
  );
}
