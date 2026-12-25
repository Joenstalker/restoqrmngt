"use client";

import {
  Activity,
  ArrowUpDown,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  Filter,
  List,
  RotateCcw,
  Search,
  Table2,
  User,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  createActivityLogsCsv,
  getActivityExportFilename,
} from "@/lib/reports/activity-export";
import type { ReportActivity } from "@/lib/reports/queries";
import { createClient } from "@/lib/supabase/browser";

type DatePreset =
  | "all"
  | "today"
  | "yesterday"
  | "7d"
  | "month"
  | "year"
  | "custom";

type ViewMode = "table" | "timeline";
type SortOrder = "newest" | "oldest";

const presetLabels: Record<Exclude<DatePreset, "custom">, string> = {
  all: "All time",
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  month: "This month",
  year: "This year",
};

function toLocalDateInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getMinutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

function parseTimeInput(value: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return null;
  }
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatActionLabel(action: string): string {
  return action
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getActionBadgeClass(action: string): string {
  const lower = action.toLowerCase();
  if (
    lower.includes("delete") ||
    lower.includes("cancel") ||
    lower.includes("remove") ||
    lower.includes("revoke")
  ) {
    return "border-rose-200 bg-rose-50 text-rose-800";
  }
  if (
    lower.includes("pay") ||
    lower.includes("complete") ||
    lower.includes("confirm") ||
    lower.includes("accept") ||
    lower.includes("create") ||
    lower.includes("add")
  ) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (
    lower.includes("update") ||
    lower.includes("edit") ||
    lower.includes("change") ||
    lower.includes("status") ||
    lower.includes("toggle")
  ) {
    return "border-amber-200 bg-amber-50 text-amber-900";
  }
  return "border-[#EAE6DF] bg-[#FAF9F6] text-[#57534E]";
}

function buildSearchHaystack(act: ReportActivity): string {
  const date = new Date(act.created_at);
  let dateTokens = "";
  if (!Number.isNaN(date.getTime())) {
    const pad = (n: number) => String(n).padStart(2, "0");
    const isoDate = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const time24 = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    const shortDate = date.toLocaleDateString("en-PH");
    const longDate = date.toLocaleDateString("en-PH", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const medDate = date.toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const time12 = date.toLocaleTimeString("en-PH", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
    dateTokens = `${isoDate} ${time24} ${shortDate} ${longDate} ${medDate} ${time12}`;
  }

  return [
    dateTokens,
    act.actor_name,
    act.entity_type,
    formatActionLabel(act.entity_type),
    act.action,
    formatActionLabel(act.action),
    act.details ?? "",
    act.id,
  ]
    .join(" ")
    .toLowerCase();
}

function formatDateDisplay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatTimeDisplay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleTimeString("en-PH", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ActivityLogsViewer({
  activities,
  isTruncated,
}: {
  activities: ReportActivity[];
  isTruncated: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [timeTo, setTimeTo] = useState("");
  const [actorFilter, setActorFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const supabase = createClient();
    let timer: number | null = null;
    const scheduleRefresh = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        timer = null;
        router.refresh();
      }, 450);
    };

    const channel = supabase
      .channel("admin-activity-logs-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "audit_events" },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      void supabase.removeChannel(channel);
    };
  }, [router]);

  const indexedActivities = useMemo(
    () =>
      activities.map((activity) => ({
        activity,
        timestamp: new Date(activity.created_at).getTime(),
        haystack: buildSearchHaystack(activity),
      })),
    [activities],
  );

  const actorOptions = useMemo(
    () =>
      Array.from(
        new Set(activities.map((a) => a.actor_name).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b)),
    [activities],
  );

  const entityOptions = useMemo(
    () =>
      Array.from(
        new Set(activities.map((a) => a.entity_type).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b)),
    [activities],
  );

  const actionOptions = useMemo(
    () =>
      Array.from(
        new Set(activities.map((a) => a.action).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b)),
    [activities],
  );

  function applyPreset(preset: Exclude<DatePreset, "custom">) {
    setDatePreset(preset);
    setPage(1);

    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
      return;
    }

    const now = new Date();
    const todayStr = toLocalDateInput(now);

    if (preset === "today") {
      setDateFrom(todayStr);
      setDateTo(todayStr);
      return;
    }

    if (preset === "yesterday") {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yStr = toLocalDateInput(yesterday);
      setDateFrom(yStr);
      setDateTo(yStr);
      return;
    }

    if (preset === "7d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setDateFrom(toLocalDateInput(start));
      setDateTo(todayStr);
      return;
    }

    if (preset === "month") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(toLocalDateInput(start));
      setDateTo(todayStr);
      return;
    }

    const start = new Date(now.getFullYear(), 0, 1);
    setDateFrom(toLocalDateInput(start));
    setDateTo(todayStr);
  }

  function clearAllFilters() {
    setQuery("");
    setDatePreset("all");
    setDateFrom("");
    setDateTo("");
    setTimeFrom("");
    setTimeTo("");
    setActorFilter("all");
    setEntityFilter("all");
    setActionFilter("all");
    setSortOrder("newest");
    setPage(1);
  }

  const normalizedTerms = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  const filteredActivities = useMemo(() => {
    const startDate = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
    const endDate = dateTo ? new Date(`${dateTo}T23:59:59.999`) : null;
    const minFrom = parseTimeInput(timeFrom);
    const minTo = parseTimeInput(timeTo);

    const matched = indexedActivities.filter(({ activity, timestamp, haystack }) => {
      if (actorFilter !== "all" && activity.actor_name !== actorFilter) {
        return false;
      }
      if (entityFilter !== "all" && activity.entity_type !== entityFilter) {
        return false;
      }
      if (actionFilter !== "all" && activity.action !== actionFilter) {
        return false;
      }

      const dt = new Date(timestamp);
      if (startDate && !Number.isNaN(startDate.getTime()) && dt < startDate) {
        return false;
      }
      if (endDate && !Number.isNaN(endDate.getTime()) && dt > endDate) {
        return false;
      }

      if (minFrom !== null || minTo !== null) {
        const currentMins = getMinutesOfDay(dt);
        if (minFrom !== null && minTo !== null) {
          if (minFrom <= minTo) {
            if (currentMins < minFrom || currentMins > minTo) {
              return false;
            }
          } else {
            // Overnight time range (e.g., 22:00 to 02:00)
            if (currentMins < minFrom && currentMins > minTo) {
              return false;
            }
          }
        } else if (minFrom !== null && currentMins < minFrom) {
          return false;
        } else if (minTo !== null && currentMins > minTo) {
          return false;
        }
      }

      if (normalizedTerms.length > 0) {
        for (const term of normalizedTerms) {
          if (!haystack.includes(term)) {
            return false;
          }
        }
      }

      return true;
    });

    matched.sort((a, b) =>
      sortOrder === "newest"
        ? b.timestamp - a.timestamp
        : a.timestamp - b.timestamp,
    );

    return matched.map((item) => item.activity);
  }, [
    indexedActivities,
    actorFilter,
    entityFilter,
    actionFilter,
    dateFrom,
    dateTo,
    timeFrom,
    timeTo,
    normalizedTerms,
    sortOrder,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredActivities.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedActivities = useMemo(
    () =>
      filteredActivities.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredActivities, safePage, pageSize],
  );

  const uniqueActorsCount = useMemo(
    () => new Set(filteredActivities.map((a) => a.actor_name)).size,
    [filteredActivities],
  );

  const topAction = useMemo(() => {
    if (filteredActivities.length === 0) {
      return null;
    }
    const counts = new Map<string, number>();
    filteredActivities.forEach((a) => {
      counts.set(a.action, (counts.get(a.action) ?? 0) + 1);
    });
    const best = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
    return best ? { action: best[0], count: best[1] } : null;
  }, [filteredActivities]);

  const activeFilterCount = [
    query.trim().length > 0,
    dateFrom.length > 0 || dateTo.length > 0,
    timeFrom.length > 0 || timeTo.length > 0,
    actorFilter !== "all",
    entityFilter !== "all",
    actionFilter !== "all",
  ].filter(Boolean).length;

  const latestActivity = filteredActivities[0] ?? null;

  return (
    <div className="space-y-6">
      {isTruncated ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Showing the latest 2,000 activity logs. Older archive records are excluded from this view.
        </div>
      ) : null}

      {/* Summary KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_24px_-20px_rgba(28,25,23,0.18)]">
          <div className="flex items-center justify-between text-[#57534E]">
            <span className="text-[11px] font-semibold tracking-wider uppercase">
              Matching logs
            </span>
            <Activity aria-hidden="true" size={16} className="text-[#D97706]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
            {filteredActivities.length.toLocaleString("en-PH")}
          </p>
          <p className="mt-0.5 text-xs text-[#57534E]">
            of {activities.length.toLocaleString("en-PH")} total loaded
          </p>
        </div>

        <div
          className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_24px_-20px_rgba(28,25,23,0.18)]"
          style={{ animationDelay: "60ms" }}
        >
          <div className="flex items-center justify-between text-[#57534E]">
            <span className="text-[11px] font-semibold tracking-wider uppercase">
              Recorded by
            </span>
            <User aria-hidden="true" size={16} className="text-[#15803D]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
            {uniqueActorsCount}
          </p>
          <p className="mt-0.5 text-xs text-[#57534E]">
            unique {uniqueActorsCount === 1 ? "actor" : "actors"} in results
          </p>
        </div>

        <div
          className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_24px_-20px_rgba(28,25,23,0.18)]"
          style={{ animationDelay: "120ms" }}
        >
          <div className="flex items-center justify-between text-[#57534E]">
            <span className="text-[11px] font-semibold tracking-wider uppercase">
              Top action
            </span>
            <Filter aria-hidden="true" size={16} className="text-sky-600" />
          </div>
          <p className="mt-2 truncate text-base font-bold text-[#1C1917]">
            {topAction ? formatActionLabel(topAction.action) : "—"}
          </p>
          <p className="mt-0.5 text-xs text-[#57534E]">
            {topAction
              ? `${topAction.count} ${topAction.count === 1 ? "event" : "events"}`
              : "No matching events"}
          </p>
        </div>

        <div
          className="animate-report-pop rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_24px_-20px_rgba(28,25,23,0.18)]"
          style={{ animationDelay: "180ms" }}
        >
          <div className="flex items-center justify-between text-[#57534E]">
            <span className="text-[11px] font-semibold tracking-wider uppercase">
              {sortOrder === "newest" ? "Latest match" : "Earliest match"}
            </span>
            <Clock3 aria-hidden="true" size={16} className="text-[#57534E]" />
          </div>
          <p className="mt-2 text-base font-bold text-[#1C1917]">
            {latestActivity ? formatTimeDisplay(latestActivity.created_at) : "—"}
          </p>
          <p className="mt-0.5 text-xs text-[#57534E]">
            {latestActivity ? formatDateDisplay(latestActivity.created_at) : "—"}
          </p>
        </div>
      </section>

      {/* Search & Multi-Filter Panel */}
      <section className="space-y-4 rounded-3xl border border-[#EAE6DF] bg-white p-4 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)] sm:p-5">
        {/* Global search across every column */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-[240px] flex-1">
            <Search
              aria-hidden="true"
              size={16}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#57534E]"
            />
            <span className="sr-only">Search all activity log columns</span>
            <input
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search anything: date, time, recorded by, action, category, details, or ID..."
              className="h-11 w-full rounded-full border border-[#EAE6DF] bg-[#FAF9F6] pr-10 pl-10 text-sm text-[#1C1917] outline-none transition focus:border-[#D97706] focus:bg-white focus:ring-2 focus:ring-[#D97706]/20"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 grid size-6 -translate-y-1/2 place-items-center rounded-full text-[#57534E] hover:bg-[#EAE6DF]"
              >
                <X aria-hidden="true" size={14} />
              </button>
            ) : null}
          </label>

          <button
            type="button"
            onClick={() =>
              setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))
            }
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#1C1917] transition hover:border-[#D97706]/50"
          >
            <ArrowUpDown aria-hidden="true" size={14} className="text-[#D97706]" />
            {sortOrder === "newest" ? "Newest first" : "Oldest first"}
          </button>

          <button
            type="button"
            onClick={() =>
              downloadCsv(
                createActivityLogsCsv(filteredActivities),
                getActivityExportFilename(),
              )
            }
            disabled={filteredActivities.length === 0}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[#1C1917] px-4 text-xs font-semibold text-white transition hover:bg-[#292524] disabled:opacity-50"
          >
            <FileText aria-hidden="true" size={14} />
            Export CSV
          </button>
        </div>

        {/* Date Quick Presets + View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE6DF] pt-4">
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Date preset filter">
            {(Object.keys(presetLabels) as Exclude<DatePreset, "custom">[]).map(
              (preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                    datePreset === preset
                      ? "bg-[#1C1917] text-white shadow-xs"
                      : "border border-[#EAE6DF] bg-[#FAF9F6] text-[#57534E] hover:border-[#D97706]/40 hover:text-[#1C1917]"
                  }`}
                >
                  {presetLabels[preset]}
                </button>
              ),
            )}
          </div>

          <div
            className="inline-flex rounded-full border border-[#EAE6DF] bg-[#FAF9F6] p-1"
            aria-label="Log display mode"
          >
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                viewMode === "table"
                  ? "bg-[#D97706] text-white"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              <Table2 aria-hidden="true" size={13} />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                viewMode === "timeline"
                  ? "bg-[#D97706] text-white"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              <List aria-hidden="true" size={13} />
              Timeline
            </button>
          </div>
        </div>

        {/* Detailed Date, Time, Recorded By, Category & Action Filters */}
        <div className="grid gap-3 border-t border-[#EAE6DF] pt-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <label className="space-y-1 text-[11px] font-semibold text-[#57534E]">
            <span className="inline-flex items-center gap-1">
              <Calendar aria-hidden="true" size={12} />
              Date from
            </span>
            <input
              type="date"
              value={dateFrom}
              onChange={(event) => {
                setDateFrom(event.target.value);
                setDatePreset("custom");
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 text-xs font-normal text-[#1C1917] outline-none focus:border-[#D97706] focus:bg-white"
            />
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-[#57534E]">
            <span className="inline-flex items-center gap-1">
              <Calendar aria-hidden="true" size={12} />
              Date to
            </span>
            <input
              type="date"
              value={dateTo}
              onChange={(event) => {
                setDateTo(event.target.value);
                setDatePreset("custom");
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 text-xs font-normal text-[#1C1917] outline-none focus:border-[#D97706] focus:bg-white"
            />
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-[#57534E]">
            <span className="inline-flex items-center gap-1">
              <Clock3 aria-hidden="true" size={12} />
              Time from
            </span>
            <input
              type="time"
              value={timeFrom}
              onChange={(event) => {
                setTimeFrom(event.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 text-xs font-normal text-[#1C1917] outline-none focus:border-[#D97706] focus:bg-white"
            />
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-[#57534E]">
            <span className="inline-flex items-center gap-1">
              <Clock3 aria-hidden="true" size={12} />
              Time to
            </span>
            <input
              type="time"
              value={timeTo}
              onChange={(event) => {
                setTimeTo(event.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 text-xs font-normal text-[#1C1917] outline-none focus:border-[#D97706] focus:bg-white"
            />
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-[#57534E]">
            <span>Recorded by</span>
            <select
              value={actorFilter}
              onChange={(event) => {
                setActorFilter(event.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 text-xs font-medium text-[#1C1917] outline-none focus:border-[#D97706] focus:bg-white"
            >
              <option value="all">All staff / actors</option>
              {actorOptions.map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-[#57534E]">
            <span>Category</span>
            <select
              value={entityFilter}
              onChange={(event) => {
                setEntityFilter(event.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 text-xs font-medium text-[#1C1917] outline-none focus:border-[#D97706] focus:bg-white"
            >
              <option value="all">All categories</option>
              {entityOptions.map((entity) => (
                <option key={entity} value={entity}>
                  {formatActionLabel(entity)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[11px] font-semibold text-[#57534E]">
            <span>Action</span>
            <select
              value={actionFilter}
              onChange={(event) => {
                setActionFilter(event.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 text-xs font-medium text-[#1C1917] outline-none focus:border-[#D97706] focus:bg-white"
            >
              <option value="all">All actions</option>
              {actionOptions.map((action) => (
                <option key={action} value={action}>
                  {formatActionLabel(action)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Active filter bar */}
        {activeFilterCount > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FAF9F6] px-3.5 py-2 text-xs">
            <span className="text-[#57534E]">
              <strong className="text-[#1C1917]">{activeFilterCount}</strong>{" "}
              active {activeFilterCount === 1 ? "filter" : "filters"} ·{" "}
              <strong className="text-[#1C1917]">
                {filteredActivities.length}
              </strong>{" "}
              {filteredActivities.length === 1 ? "result" : "results"}
              {timeFrom && timeTo && timeFrom > timeTo
                ? " (overnight time window)"
                : ""}
            </span>
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 rounded-full border border-[#EAE6DF] bg-white px-3 py-1 font-semibold text-[#1C1917] transition hover:border-rose-300 hover:text-rose-700"
            >
              <RotateCcw aria-hidden="true" size={12} />
              Clear all filters
            </button>
          </div>
        ) : null}
      </section>

      {/* Results Area */}
      <section className="animate-report-pop overflow-hidden rounded-3xl border border-[#EAE6DF] bg-white shadow-[0_8px_30px_-24px_rgba(28,25,23,0.18)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE6DF] px-5 py-4">
          <div className="flex items-center gap-2">
            <Activity aria-hidden="true" size={16} className="text-[#D97706]" />
            <h2 className="text-base font-bold text-[#1C1917]">
              Audit log entries ({filteredActivities.length.toLocaleString("en-PH")})
            </h2>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#57534E]">
            <span>Rows per page</span>
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-[#EAE6DF] bg-[#FAF9F6] px-2 text-xs font-semibold text-[#1C1917]"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
        </div>

        {paginatedActivities.length > 0 ? (
          viewMode === "table" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EAE6DF] bg-[#FAF9F6] text-[11px] font-semibold tracking-wider text-[#57534E] uppercase">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Recorded by</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE6DF]/70">
                  {paginatedActivities.map((act) => (
                    <tr
                      key={act.id}
                      className="transition-colors hover:bg-[#FAF9F6]"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-[#1C1917]">
                        {formatDateDisplay(act.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#57534E]">
                        {formatTimeDisplay(act.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#1C1917]">
                        {act.actor_name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] font-medium text-[#57534E]">
                          {formatActionLabel(act.entity_type)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getActionBadgeClass(act.action)}`}
                        >
                          {formatActionLabel(act.action)}
                        </span>
                      </td>
                      <td className="min-w-[240px] px-4 py-3 text-xs leading-5 text-[#57534E]">
                        {act.details || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ol className="divide-y divide-[#EAE6DF]/70">
              {paginatedActivities.map((act) => (
                <li
                  key={act.id}
                  className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-[#FAF9F6] sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getActionBadgeClass(act.action)}`}
                      >
                        {formatActionLabel(act.action)}
                      </span>
                      <span className="rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] font-medium text-[#57534E]">
                        {formatActionLabel(act.entity_type)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#1C1917]">
                      {act.details || formatActionLabel(act.action)}
                    </p>
                    <p className="text-xs text-[#57534E]">
                      Recorded by{" "}
                      <span className="font-semibold text-[#1C1917]">
                        {act.actor_name}
                      </span>{" "}
                      · <span className="font-mono text-[11px]">{act.action}</span>
                    </p>
                  </div>

                  <div className="shrink-0 text-left text-xs text-[#57534E] sm:text-right">
                    <p className="font-semibold text-[#1C1917]">
                      {formatDateDisplay(act.created_at)}
                    </p>
                    <p className="font-mono">
                      {formatTimeDisplay(act.created_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )
        ) : (
          <div className="px-5 py-14 text-center">
            <Activity
              aria-hidden="true"
              size={28}
              className="mx-auto text-[#A8A29E]"
            />
            <p className="mt-3 text-sm font-semibold text-[#1C1917]">
              No activity logs match your filters
            </p>
            <p className="mt-1 text-xs text-[#57534E]">
              Try widening your date/time window or clearing your search query.
            </p>
            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1C1917] px-4 text-xs font-semibold text-white hover:bg-[#292524]"
              >
                <RotateCcw aria-hidden="true" size={13} />
                Reset filters
              </button>
            ) : null}
          </div>
        )}

        {/* Pagination Footer */}
        {filteredActivities.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE6DF] bg-[#FAF9F6]/60 px-5 py-3 text-xs text-[#57534E]">
            <span>
              Showing{" "}
              <strong className="text-[#1C1917]">
                {(safePage - 1) * pageSize + 1}
              </strong>
              –
              <strong className="text-[#1C1917]">
                {Math.min(safePage * pageSize, filteredActivities.length)}
              </strong>{" "}
              of{" "}
              <strong className="text-[#1C1917]">
                {filteredActivities.length}
              </strong>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="grid size-8 place-items-center rounded-lg border border-[#EAE6DF] bg-white text-[#1C1917] transition hover:bg-[#FAF9F6] disabled:opacity-40"
              >
                <ChevronLeft aria-hidden="true" size={15} />
              </button>
              <span className="px-2 font-semibold text-[#1C1917]">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="grid size-8 place-items-center rounded-lg border border-[#EAE6DF] bg-white text-[#1C1917] transition hover:bg-[#FAF9F6] disabled:opacity-40"
              >
                <ChevronRight aria-hidden="true" size={15} />
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
