import type { ReportActivity } from "@/lib/reports/queries";

const headers = [
  "Date",
  "Time",
  "Recorded By",
  "Category",
  "Action",
  "Details",
  "Log ID",
];

function escapeCsvCell(value: string | number) {
  const text = String(value);
  const safeText = /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export function getActivityExportFilename() {
  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return `restaurant-activity-logs-${date}.csv`;
}

export function createActivityLogsCsv(activities: ReportActivity[]) {
  const rows = [
    headers,
    ...activities.map((activity) => {
      const date = new Date(activity.created_at);
      const pad = (part: number) => String(part).padStart(2, "0");
      const dateText = Number.isNaN(date.getTime())
        ? "Invalid date"
        : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      const timeText = Number.isNaN(date.getTime())
        ? "—"
        : `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

      return [
        dateText,
        timeText,
        activity.actor_name,
        activity.entity_type,
        activity.action,
        activity.details ?? "",
        activity.id,
      ];
    }),
  ];

  const csv = rows
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");

  return `\uFEFF${csv}`;
}
