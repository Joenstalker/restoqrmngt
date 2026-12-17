"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import type { PublicTableSummary } from "@/lib/menu/types";

const STATUS_META = {
  available: {
    label: "Open",
    dot: "bg-[#16A34A]",
    pill: "border-[#16A34A]/25 bg-[#16A34A]/8 text-[#15803D]",
    ring: "border-[#16A34A]/30 bg-white",
  },
  cleaning: {
    label: "Cleaning",
    dot: "bg-[#D97706]",
    pill: "border-[#D97706]/25 bg-[#D97706]/10 text-[#B45309]",
    ring: "border-[#D97706]/30 bg-[#FFFBEB]/60",
  },
  occupied: {
    label: "Occupied",
    dot: "bg-[#78716C]",
    pill: "border-[#EAE6DF] bg-[#FAF9F6] text-[#57534E]",
    ring: "border-[#EAE6DF] bg-[#FAF9F6]",
  },
} as const;

function formatTableLabel(tableNumber: string): string {
  const cleaned = tableNumber.replace(/^table\s*/i, "").trim();
  return /^T\d+/i.test(cleaned) ? cleaned.toUpperCase() : `T${cleaned}`;
}

export function LiveFloorPlan({
  tables,
  address,
}: {
  tables: PublicTableSummary[];
  address: string;
}) {
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  const openCount = tables.filter(
    (table) => (table.status ?? "available") === "available",
  ).length;

  const selectedTable =
    tables.find((table) => table.id === selectedTableId) ?? null;

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

  return (
    <div
      id="tables"
      className="flex h-full flex-col justify-between rounded-3xl border border-[#EAE6DF] bg-white p-5 shadow-[0_8px_30px_-24px_rgba(28,25,23,0.22)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[#1C1917]">
            Live Table Status
          </h2>
          <p className="text-xs text-[#57534E]">
            Tap a table to inspect current status
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 py-1 text-xs font-semibold text-[#1C1917]">
          <span className="size-2 rounded-full bg-[#16A34A]" />
          {tables.length > 0
            ? `${openCount} / ${tables.length} Tables Open`
            : "0 Tables Configured"}
        </span>
      </div>

      {/* Minimalist top-down geometric dining room floor plan */}
      <div className="relative mt-4 rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-xl border border-dashed border-[#EAE6DF]"
        />

        {tables.length > 0 ? (
          <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tables.map((table) => {
              const status = table.status ?? "available";
              const meta = STATUS_META[status];
              const isSelected = selectedTableId === table.id;
              const shortLabel = formatTableLabel(table.table_number);

              return (
                <button
                  key={table.id}
                  type="button"
                  onClick={() =>
                    setSelectedTableId((prev) =>
                      prev === table.id ? null : table.id,
                    )
                  }
                  title={`Table ${table.table_number}: ${meta.label}`}
                  aria-label={`Table ${table.table_number}, ${meta.label}`}
                  className={`tactile-press group relative flex flex-col items-center justify-center rounded-2xl border px-2 py-3.5 transition-transform hover:-translate-y-0.5 ${
                    meta.ring
                  } ${
                    isSelected
                      ? "ring-2 ring-[#D97706] ring-offset-1"
                      : "hover:border-[#D97706]/50"
                  }`}
                >
                  {/* Top & bottom architectural chair markers */}
                  <span
                    aria-hidden="true"
                    className="mb-1.5 h-1 w-6 rounded-full bg-[#EAE6DF]"
                  />
                  <div className="flex items-center gap-1.5">
                    <span className={`size-2 rounded-full ${meta.dot}`} />
                    <span className="text-xs font-bold tracking-tight text-[#1C1917]">
                      {shortLabel}
                    </span>
                  </div>
                  <span
                    className={`mt-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.pill}`}
                  >
                    {meta.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1 w-6 rounded-full bg-[#EAE6DF]"
                  />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="relative py-8 text-center text-xs text-[#57534E]">
            Tables added by staff will appear on this live floor plan.
          </div>
        )}

        {selectedTable ? (
          <div className="relative mt-3 flex items-center justify-between rounded-xl border border-[#EAE6DF] bg-white px-3 py-2 text-xs">
            <span className="font-semibold text-[#1C1917]">
              {/^table\s+/i.test(selectedTable.table_number)
                ? selectedTable.table_number
                : `Table ${selectedTable.table_number}`}
            </span>
            <span className="text-[#57534E]">
              {STATUS_META[selectedTable.status ?? "available"].label === "Open"
                ? "Ready for seating — ask reception to assign"
                : STATUS_META[selectedTable.status ?? "available"].label ===
                    "Cleaning"
                  ? "Being sanitized for next guests"
                  : "Currently dining"}
            </span>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#57534E]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#16A34A]" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#D97706]" />
            Cleaning
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#78716C]" />
            Occupied
          </span>
        </div>

        <a
          href={mapsHref}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 py-1 font-medium text-[#1C1917] transition-colors hover:border-[#D97706]/50"
        >
          <MapPin aria-hidden="true" size={12} className="text-[#D97706]" />
          <span className="max-w-[190px] truncate">{address}</span>
        </a>
      </div>
    </div>
  );
}
