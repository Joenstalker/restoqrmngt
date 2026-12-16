import Link from "next/link";
import type { ReactNode } from "react";
import type { AppRole, UserProfile } from "@/lib/auth/roles";
import { LogoutButton } from "./logout-button";

const navigation: Record<AppRole, { href: string; label: string }[]> = {
  admin: [
    { href: "/admin", label: "Overview" },
    { href: "/staff", label: "Restaurant operations" },
    { href: "/kitchen", label: "Kitchen display" },
    { href: "/account", label: "My account" },
  ],
  staff: [
    { href: "/staff", label: "Restaurant operations" },
    { href: "/kitchen", label: "Kitchen display" },
    { href: "/account", label: "My account" },
  ],
  kitchen: [
    { href: "/kitchen", label: "Kitchen display" },
    { href: "/account", label: "My account" },
  ],
};

export function DashboardShell({
  profile,
  children,
}: {
  profile: UserProfile;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-secondary/60 md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-border bg-white p-5 md:min-h-screen md:border-r md:border-b-0">
        <Link className="font-semibold tracking-tight text-primary" href="/">
          Restaurant operations
        </Link>
        <p className="mt-1 text-xs text-muted-foreground">
          {profile.role === "admin"
            ? "Administrator"
            : profile.role === "staff"
              ? "Restaurant staff"
              : "Kitchen staff"}
        </p>
        <nav className="mt-7 flex gap-2 overflow-x-auto md:flex-col">
          {navigation[profile.role].map((item) => (
            <Link
              className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
              href={item.href}
              key={item.href}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-border bg-white px-5 py-4 sm:px-8">
          <Link href="/account" className="flex items-center gap-3 group">
            <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold text-primary">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="size-full object-cover"
                />
              ) : (
                profile.full_name
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase())
                  .join("")
              )}
            </span>
            <span>
              <p className="text-sm font-medium group-hover:underline">
                {profile.full_name}
              </p>
              <p className="text-xs text-muted-foreground">{profile.email}</p>
            </span>
          </Link>
          <LogoutButton />
        </header>
        <main className="mx-auto w-full max-w-7xl p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
}
