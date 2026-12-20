"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Home,
  LayoutDashboard,
  RefreshCw,
  ShieldAlert,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";

type StatusVariant = "not-found" | "unauthorized" | "error";

type SuggestedRoute = {
  href: string;
  label: string;
  description: string;
};

const defaultRoutes: SuggestedRoute[] = [
  {
    href: "/",
    label: "Digital Menu",
    description: "Public customer landing & menu",
  },
  {
    href: "/auth/continue",
    label: "My Workspace",
    description: "Auto-route to your authorized dashboard",
  },
  {
    href: "/login",
    label: "Staff Sign In",
    description: "Admin, Reception & Kitchen login",
  },
];

function getSmartRoutes(pathname: string | null): SuggestedRoute[] {
  const path = (pathname ?? "").toLowerCase();

  if (path.includes("admin") || path.includes("staff") || path.includes("kitchen")) {
    return [
      {
        href: "/auth/continue",
        label: "My Authorized Dashboard",
        description: "Jump to the workspace your role permits",
      },
      {
        href: "/account",
        label: "My Account",
        description: "Manage your personal profile & avatar",
      },
      {
        href: "/login",
        label: "Switch Account",
        description: "Sign in with a different staff role",
      },
    ];
  }

  if (path.includes("table") || path.includes("menu") || path.includes("order")) {
    return [
      {
        href: "/",
        label: "Digital Menu",
        description: "Browse dishes & table availability",
      },
      {
        href: "/table",
        label: "Table Access",
        description: "View table status & QR entry",
      },
      {
        href: "/login",
        label: "Staff Sign In",
        description: "For restaurant team members",
      },
    ];
  }

  return defaultRoutes;
}

const variantMeta: Record<
  StatusVariant,
  {
    code: string;
    badge: string;
    title: string;
    subtitle: string;
    accentClass: string;
  }
> = {
  "not-found": {
    code: "404",
    badge: "ROUTE_NOT_FOUND",
    title: "You’re off the restaurant map",
    subtitle:
      "The URL you entered does not match an active route. Use the guided destinations below to get back on track.",
    accentClass: "text-[#d78a42] border-[#d78a42]/40 bg-[#d78a42]/10",
  },
  unauthorized: {
    code: "403",
    badge: "ACCESS_RESTRICTED",
    title: "This workspace is restricted",
    subtitle:
      "Your current account or role does not have permission for this route. Jump to your authorized workspace or sign in with another account.",
    accentClass: "text-amber-300 border-amber-400/40 bg-amber-400/10",
  },
  error: {
    code: "500",
    badge: "SYSTEM_FAULT",
    title: "Temporary system interruption",
    subtitle:
      "A server or data connection error interrupted this page. You can retry right away or return to a safe workspace.",
    accentClass: "text-rose-300 border-rose-400/40 bg-rose-400/10",
  },
};

const emptySubscribe = () => () => {};

export function SystemStatusScreen({
  variant,
  digest,
  onRetry,
}: {
  variant: StatusVariant;
  digest?: string;
  onRetry?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const displayPath = isHydrated ? pathname || "/" : "/";
  const meta = variantMeta[variant];
  const suggestions = getSmartRoutes(displayPath);

  const Icon =
    variant === "not-found"
      ? Compass
      : variant === "unauthorized"
        ? ShieldAlert
        : AlertTriangle;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#13221b] px-4 py-12 text-[#f6f4ec]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(215,138,66,0.16),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(113,131,106,0.24),transparent_50%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(255,255,255,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:42px_42px]"
      />

      <section className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-white/15 bg-[#1b2f26]/85 p-7 shadow-[0_30px_90px_-30px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:p-10">
        <div
          aria-hidden="true"
          className="animate-scan-sweep pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent via-[#d78a42]/10 to-transparent"
        />

        <div className="relative flex flex-col items-center text-center">
          <div className="relative grid size-28 place-items-center">
            <span
              aria-hidden="true"
              className="animate-orbit-slow absolute inset-0 rounded-full border border-dashed border-[#d78a42]/50"
            />
            <span
              aria-hidden="true"
              className="animate-orbit-reverse absolute inset-2.5 rounded-full border border-white/20"
            />
            <span
              aria-hidden="true"
              className="animate-pulse absolute inset-5 rounded-full bg-[#d78a42]/20 blur-md"
            />
            <span className="relative grid size-16 place-items-center rounded-2xl border border-white/20 bg-[#263d32] shadow-inner">
              <Icon aria-hidden="true" size={28} className="text-[#f3c68f]" />
            </span>
          </div>

          <div
            className={`mt-6 inline-flex items-center gap-2 rounded-full border px-3.5 py-1 font-mono text-xs font-semibold tracking-widest ${meta.accentClass}`}
          >
            <span className="size-1.5 animate-pulse rounded-full bg-current" />
            <span>
              {meta.code} · {meta.badge}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {meta.title}
          </h1>
          <p className="mt-2.5 max-w-lg text-sm leading-6 text-white/75">
            {meta.subtitle}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 font-mono text-xs text-white/75">
            <UtensilsCrossed aria-hidden="true" size={13} className="text-[#d78a42]" />
            <span>URL:</span>
            <span className="text-white">{displayPath}</span>
            {digest ? (
              <>
                <span className="text-white/30">|</span>
                <span className="text-white/60">REF {digest}</span>
              </>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#d78a42] px-4 text-sm font-semibold text-[#13221b] transition hover:bg-[#e59b55]"
              >
                <RefreshCw aria-hidden="true" size={15} />
                Retry page
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 text-sm font-medium text-white transition hover:bg-white/10"
            >
              <ArrowLeft aria-hidden="true" size={15} />
              Go back
            </button>

            <Link
              href="/"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 text-sm font-medium text-white transition hover:bg-white/10"
            >
              <Home aria-hidden="true" size={15} />
              Home
            </Link>
          </div>
        </div>

        <div className="relative mt-8 border-t border-white/10 pt-6">
          <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-white/60 uppercase">
            <LayoutDashboard aria-hidden="true" size={13} />
            Guided destinations
          </p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {suggestions.map((route) => (
              <Link
                key={route.href}
                href={route.href}
                className="group rounded-2xl border border-white/10 bg-white/5 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#d78a42]/50 hover:bg-white/10"
              >
                <p className="text-sm font-semibold text-white group-hover:text-[#f3c68f]">
                  {route.label}
                </p>
                <p className="mt-1 text-xs leading-4 text-white/65">
                  {route.description}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
