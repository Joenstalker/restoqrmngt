"use client";

import {
  BarChart3,
  ChefHat,
  ConciergeBell,
  LayoutDashboard,
  Menu,
  ScrollText,
  Settings,
  UserCircle,
  Users,
  Utensils,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  hasAnyPermission,
  hasPermission,
  menuAccessPermissions,
  roleFullLabels,
  type AppPermission,
  type UserProfile,
} from "@/lib/auth/roles";
import { SiteFooter } from "@/components/system/site-footer";
import { cn } from "@/lib/utils";
import { LogoutButton } from "./logout-button";

type NavItem = {
  href: string;
  label: string;
  permission?: AppPermission | readonly AppPermission[];
  icon: typeof LayoutDashboard;
};

const navItems: NavItem[] = [
  {
    href: "/admin",
    label: "Overview",
    permission: "view_overview",
    icon: LayoutDashboard,
  },
  {
    href: "/admin/staff",
    label: "Staff management",
    permission: "manage_staff",
    icon: Users,
  },
  {
    href: "/staff",
    label: "Reception desk",
    permission: "manage_tables",
    icon: ConciergeBell,
  },
  {
    href: "/kitchen",
    label: "Kitchen display",
    permission: "view_kitchen",
    icon: ChefHat,
  },
  {
    href: "/admin/menu",
    label: "Menu management",
    permission: menuAccessPermissions,
    icon: Utensils,
  },
  {
    href: "/admin/settings",
    label: "Settings",
    permission: "manage_settings",
    icon: Settings,
  },
  {
    href: "/admin/reports",
    label: "Sales reports",
    permission: "view_reports",
    icon: BarChart3,
  },
  {
    href: "/admin/logs",
    label: "Activity logs",
    permission: "view_reports",
    icon: ScrollText,
  },
  {
    href: "/account",
    label: "My account",
    icon: UserCircle,
  },
];

export function DashboardShell({
  profile,
  children,
}: {
  profile: UserProfile;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const visibleNavItems = navItems.filter((item) => {
    if (!item.permission) {
      return true;
    }
    if (Array.isArray(item.permission)) {
      return hasAnyPermission(profile, item.permission);
    }
    return hasPermission(profile, item.permission as AppPermission);
  });

  const initials = profile.full_name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="hud-blueprint-surface flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-[#263d32]/12 bg-white/85 px-[max(1rem,env(safe-area-inset-left))] backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen((open) => !open)}
            aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileNavOpen}
            className="grid size-9 place-items-center rounded-lg border border-border hover:bg-secondary md:hidden"
          >
            {mobileNavOpen ? (
              <X aria-hidden="true" size={18} />
            ) : (
              <Menu aria-hidden="true" size={18} />
            )}
          </button>

          <Link
            href="/"
            className="flex items-center gap-2.5 font-semibold tracking-tight text-primary"
          >
            <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground">
              <UtensilsCrossed aria-hidden="true" size={15} />
            </span>
            <span>Restaurant operations</span>
          </Link>

          <span className="hidden rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground sm:inline-block">
            {roleFullLabels[profile.role]}
          </span>
        </div>

        <Link href="/account" className="group flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium group-hover:underline">
              {profile.full_name}
            </p>
            <p className="text-xs text-muted-foreground">{profile.email}</p>
          </div>
          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold text-primary">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="size-full object-cover"
              />
            ) : (
              initials
            )}
          </span>
        </Link>
      </header>

      <div className="flex flex-1">
        <aside
          className={cn(
            "fixed top-16 bottom-0 left-0 z-20 flex w-64 shrink-0 flex-col justify-between overflow-y-auto border-r border-[#263d32]/12 bg-white/80 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md transition-transform md:sticky md:top-16 md:h-[calc(100dvh-4rem)] md:translate-x-0",
            mobileNavOpen ? "translate-x-0 shadow-xl" : "-translate-x-full",
          )}
        >
          <nav aria-label="Dashboard navigation" className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={cn(
                    "relative flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                    isActive
                      ? "bg-gradient-to-r from-[#263d32] to-[#2e4b3d] text-primary-foreground shadow-[0_6px_18px_-6px_rgba(38,61,50,0.55)]"
                      : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground",
                  )}
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-full bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.95)]"
                    />
                  ) : null}
                  <span className="flex items-center gap-3">
                    <Icon aria-hidden="true" size={17} />
                    <span>{item.label}</span>
                  </span>
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.95)]"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-border pt-4">
            <LogoutButton
              className="w-full justify-start"
              fullName={profile.full_name}
              role={profile.role}
            />
          </div>
        </aside>

        {mobileNavOpen ? (
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 top-16 z-10 bg-black/30 md:hidden"
          />
        ) : null}

        <main className="flex min-w-0 flex-1 flex-col">
          <div
            key={pathname}
            className="dashboard-enter mx-auto w-full max-w-7xl flex-1 p-5 sm:p-8"
          >
            {children}
          </div>
          <SiteFooter className="bg-white/60" />
        </main>
      </div>
    </div>
  );
}
