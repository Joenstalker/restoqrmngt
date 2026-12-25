"use client";

import { Archive, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { ArchivedStaffManager } from "@/components/admin/archived-staff-manager";
import { StaffManager } from "@/components/admin/staff-manager";
import type { AdminStaffProfile } from "@/lib/admin/staff-queries";
import { cn } from "@/lib/utils";

type StaffTab = "active" | "archived";

export function StaffWorkspace({
  activeProfiles,
  archivedProfiles,
  initialTab,
}: {
  activeProfiles: AdminStaffProfile[];
  archivedProfiles: AdminStaffProfile[];
  initialTab: StaffTab;
}) {
  const [activeTab, setActiveTab] = useState<StaffTab>(initialTab);

  useEffect(() => {
    function handlePopState() {
      setActiveTab(
        window.location.pathname.startsWith("/admin/staff/archived")
          ? "archived"
          : "active",
      );
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function switchTab(nextTab: StaffTab) {
    if (nextTab === activeTab) {
      return;
    }
    setActiveTab(nextTab);
    const nextPath =
      nextTab === "archived" ? "/admin/staff/archived" : "/admin/staff";
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, "", nextPath);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-primary">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          {activeTab === "archived"
            ? "Archived staff"
            : "Staff & RBAC management"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {activeTab === "archived"
            ? "Review deactivated staff accounts, restore access, or permanently delete accounts."
            : "Add employees, manage active accounts, and configure per-user or global access permissions."}
        </p>
      </header>

      <nav
        aria-label="Staff management sections"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
      >
        <button
          type="button"
          onClick={() => switchTab("active")}
          aria-current={activeTab === "active" ? "page" : undefined}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
            activeTab === "active"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "border border-border bg-white text-muted-foreground hover:bg-secondary hover:text-foreground",
          )}
        >
          <Users aria-hidden="true" size={15} />
          <span>Active staff</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
              activeTab === "active"
                ? "bg-white/20 text-primary-foreground"
                : "bg-secondary text-muted-foreground",
            )}
          >
            {activeProfiles.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("archived")}
          aria-current={activeTab === "archived" ? "page" : undefined}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
            activeTab === "archived"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "border border-border bg-white text-muted-foreground hover:bg-secondary hover:text-foreground",
          )}
        >
          <Archive aria-hidden="true" size={15} />
          <span>Archived</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
              activeTab === "archived"
                ? "bg-white/20 text-primary-foreground"
                : archivedProfiles.length > 0
                  ? "bg-amber-100 text-amber-800"
                  : "bg-secondary text-muted-foreground",
            )}
          >
            {archivedProfiles.length}
          </span>
        </button>
      </nav>

      {/* Keep both panels mounted so switching tabs is instant and preserves search/draft state. */}
      <div hidden={activeTab !== "active"}>
        <StaffManager
          profiles={activeProfiles}
          onNavigateArchived={() => switchTab("archived")}
        />
      </div>
      <div hidden={activeTab !== "archived"}>
        <ArchivedStaffManager
          profiles={archivedProfiles}
          onNavigateActive={() => switchTab("active")}
        />
      </div>
    </div>
  );
}
