import { UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandWaveBars({
  className,
  barClassName,
}: {
  className?: string;
  barClassName?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex h-4 items-center gap-1", className)}
    >
      <span
        className={cn(
          "animate-process-wave h-3 w-1 rounded-full bg-current",
          barClassName,
        )}
        style={{ animationDelay: "0ms" }}
      />
      <span
        className={cn(
          "animate-process-wave h-4 w-1 rounded-full bg-current",
          barClassName,
        )}
        style={{ animationDelay: "120ms" }}
      />
      <span
        className={cn(
          "animate-process-wave h-2.5 w-1 rounded-full bg-current",
          barClassName,
        )}
        style={{ animationDelay: "240ms" }}
      />
      <span
        className={cn(
          "animate-process-wave h-3.5 w-1 rounded-full bg-current",
          barClassName,
        )}
        style={{ animationDelay: "360ms" }}
      />
    </span>
  );
}

export function BrandLoader({
  label = "Preparing your workspace",
  sublabel = "Syncing live orders, tables, and service details...",
  variant = "section",
  className,
}: {
  label?: string;
  sublabel?: string;
  variant?: "fullscreen" | "section";
  className?: string;
}) {
  const isFullscreen = variant === "fullscreen";

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center px-6 text-center",
        isFullscreen
          ? "hud-blueprint-surface min-h-dvh w-full py-12"
          : "min-h-[50dvh] w-full py-16",
        className,
      )}
    >
      <div className="relative mb-6 grid size-24 place-items-center">
        <span
          aria-hidden="true"
          className="animate-orbit-slow absolute inset-0 rounded-full border-2 border-dashed border-[#263d32]/25"
        />
        <span
          aria-hidden="true"
          className="animate-orbit-reverse absolute inset-2 rounded-full border-2 border-transparent border-t-[#D97706] border-r-[#D97706]/50"
        />
        <span className="relative grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#263d32] to-[#315041] text-[#FAF9F6] shadow-[0_14px_30px_-10px_rgba(38,61,50,0.55)]">
          <UtensilsCrossed aria-hidden="true" size={24} />
        </span>
      </div>

      <p className="text-base font-semibold tracking-tight text-[#1f3329]">
        {label}
      </p>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
        {sublabel}
      </p>

      <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#263d32]/12 bg-white/80 px-3.5 py-1.5 text-[#D97706] shadow-xs">
        <BrandWaveBars />
        <span className="text-[11px] font-semibold tracking-wide text-[#263d32] uppercase">
          Loading
        </span>
      </div>
    </div>
  );
}

export function DashboardContentSkeleton({
  label = "Loading workspace",
  sublabel = "Fetching the latest live data...",
}: {
  label?: string;
  sublabel?: string;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-3.5 w-24 animate-pulse rounded-full bg-[#263d32]/12" />
          <div className="h-8 w-56 animate-pulse rounded-xl bg-[#263d32]/12" />
          <div className="h-3.5 w-72 max-w-full animate-pulse rounded-full bg-[#263d32]/10" />
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#263d32]/15 bg-white/85 px-3.5 py-2 text-[#D97706] shadow-xs">
          <BrandWaveBars className="h-3.5" />
          <span className="text-xs font-semibold text-[#263d32]">{label}</span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="hud-glass-card space-y-3 rounded-2xl p-5"
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-20 animate-pulse rounded-full bg-[#263d32]/12" />
              <div className="size-5 animate-pulse rounded-md bg-[#263d32]/10" />
            </div>
            <div className="h-8 w-16 animate-pulse rounded-lg bg-[#263d32]/15" />
            <div className="h-3 w-32 animate-pulse rounded-full bg-[#263d32]/10" />
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-white/90">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="h-3.5 w-36 animate-pulse rounded-full bg-[#263d32]/12" />
          <span className="text-xs text-muted-foreground">{sublabel}</span>
        </div>
        <div className="divide-y divide-border p-5">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
              <div className="size-10 shrink-0 animate-pulse rounded-full bg-[#263d32]/12" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-40 animate-pulse rounded-full bg-[#263d32]/12" />
                <div className="h-3 w-56 max-w-full animate-pulse rounded-full bg-[#263d32]/10" />
              </div>
              <div className="hidden h-8 w-24 animate-pulse rounded-lg bg-[#263d32]/10 sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
