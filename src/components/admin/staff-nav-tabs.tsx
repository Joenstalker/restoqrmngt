"use client";

import { Archive, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function StaffNavTabs({
  activeCount,
  archivedCount,
}: {
  activeCount: number;
  archivedCount: number;
}) {
  const pathname = usePathname();
  const isArchived = pathname.startsWith("/admin/staff/archived");

  return (
    <nav
      aria-label="Staff management sections"
      className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
    >
      <Link
        href="/admin/staff"
        className={cn(
          "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
          !isArchived
            ? "bg-primary text-primary-foreground shadow-sm"
            : "border border-border bg-white text-muted-foreground hover:bg-secondary hover:text-foreground",
        )}
      >
        <Users aria-hidden="true" size={15} />
        <span>Active staff</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
            !isArchived
              ? "bg-white/20 text-primary-foreground"
              : "bg-secondary text-muted-foreground",
          )}
        >
          {activeCount}
        </span>
      </Link>

      <Link
        href="/admin/staff/archived"
        className={cn(
          "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
          isArchived
            ? "bg-primary text-primary-foreground shadow-sm"
            : "border border-border bg-white text-muted-foreground hover:bg-secondary hover:text-foreground",
        )}
      >
        <Archive aria-hidden="true" size={15} />
        <span>Archived</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
            isArchived
              ? "bg-white/20 text-primary-foreground"
              : archivedCount > 0
                ? "bg-amber-100 text-amber-800"
                : "bg-secondary text-muted-foreground",
          )}
        >
          {archivedCount}
        </span>
      </Link>
    </nav>
  );
}
