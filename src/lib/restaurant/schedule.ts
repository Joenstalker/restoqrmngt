export const DAY_ORDER = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;

export type DayKey = (typeof DAY_ORDER)[number];

export const DAY_LABELS: Record<DayKey, { short: string; full: string }> = {
  mon: { short: "Mon", full: "Monday" },
  tue: { short: "Tue", full: "Tuesday" },
  wed: { short: "Wed", full: "Wednesday" },
  thu: { short: "Thu", full: "Thursday" },
  fri: { short: "Fri", full: "Friday" },
  sat: { short: "Sat", full: "Saturday" },
  sun: { short: "Sun", full: "Sunday" },
};

export type DaySchedule = {
  is_open: boolean;
  open_time: string;
  close_time: string;
};

export type WeeklySchedule = Record<DayKey, DaySchedule>;

export type CustomerGuideStep = {
  title: string;
  description: string;
};

const DEFAULT_DAY: DaySchedule = {
  is_open: true,
  open_time: "10:00",
  close_time: "21:00",
};

export const DEFAULT_WEEKLY_SCHEDULE: WeeklySchedule = {
  mon: { ...DEFAULT_DAY },
  tue: { ...DEFAULT_DAY },
  wed: { ...DEFAULT_DAY },
  thu: { ...DEFAULT_DAY },
  fri: { ...DEFAULT_DAY },
  sat: { ...DEFAULT_DAY },
  sun: { ...DEFAULT_DAY },
};

export const DEFAULT_CUSTOMER_GUIDE_STEPS: CustomerGuideStep[] = [
  {
    title: "Browse menu & open tables",
    description:
      "Check available tables and explore our dishes before you sit.",
  },
  {
    title: "Ask staff to seat you",
    description:
      "Approach reception to confirm your table assignment and get your table QR.",
  },
  {
    title: "Scan QR & place orders",
    description:
      "Everyone at your table can scan the QR to add dishes to the shared order.",
  },
  {
    title: "Track & settle your bill",
    description:
      "Watch kitchen updates live and pay at reception when you are ready.",
  },
];

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function normalizeTime(value: unknown, fallback: string): string {
  if (typeof value === "string" && TIME_PATTERN.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

export function normalizeWeeklySchedule(raw: unknown): WeeklySchedule {
  const source =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const result = {} as WeeklySchedule;
  for (const day of DAY_ORDER) {
    const entry = source[day];
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const record = entry as Record<string, unknown>;
      result[day] = {
        is_open:
          typeof record.is_open === "boolean"
            ? record.is_open
            : DEFAULT_DAY.is_open,
        open_time: normalizeTime(record.open_time, DEFAULT_DAY.open_time),
        close_time: normalizeTime(record.close_time, DEFAULT_DAY.close_time),
      };
    } else {
      result[day] = { ...DEFAULT_DAY };
    }
  }
  return result;
}

export function normalizeGuideSteps(raw: unknown): CustomerGuideStep[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_CUSTOMER_GUIDE_STEPS.map((step) => ({ ...step }));
  }
  const cleaned = raw
    .map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return null;
      }
      const record = item as Record<string, unknown>;
      const title = typeof record.title === "string" ? record.title.trim() : "";
      const description =
        typeof record.description === "string" ? record.description.trim() : "";
      if (!title && !description) {
        return null;
      }
      return {
        title: title || "Step",
        description,
      };
    })
    .filter((step): step is CustomerGuideStep => step !== null);

  return cleaned.length > 0
    ? cleaned
    : DEFAULT_CUSTOMER_GUIDE_STEPS.map((step) => ({ ...step }));
}

export function formatTime12h(hhmm: string): string {
  const match = TIME_PATTERN.exec(hhmm.trim());
  if (!match) {
    return hhmm;
  }
  const hour24 = Number(match[1]);
  const minute = match[2];
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

function toMinutes(hhmm: string): number {
  const match = TIME_PATTERN.exec(hhmm.trim());
  if (!match) {
    return 0;
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function summarizeWeeklySchedule(schedule: WeeklySchedule): string {
  const openDays = DAY_ORDER.filter((day) => schedule[day].is_open);
  if (openDays.length === 0) {
    return "Currently closed";
  }

  const first = schedule[openDays[0]];
  const allSameHours = openDays.every(
    (day) =>
      schedule[day].open_time === first.open_time &&
      schedule[day].close_time === first.close_time,
  );

  const timeRange = `${formatTime12h(first.open_time)} – ${formatTime12h(first.close_time)}`;

  if (openDays.length === 7 && allSameHours) {
    return `Daily · ${timeRange}`;
  }

  if (
    openDays.length === 5 &&
    openDays.join(",") === "mon,tue,wed,thu,fri" &&
    allSameHours
  ) {
    return `Mon–Fri · ${timeRange}`;
  }

  if (
    openDays.length === 6 &&
    openDays.join(",") === "mon,tue,wed,thu,fri,sat" &&
    allSameHours
  ) {
    return `Mon–Sat · ${timeRange}`;
  }

  if (allSameHours) {
    const dayNames = openDays.map((d) => DAY_LABELS[d].short).join(", ");
    return `${dayNames} · ${timeRange}`;
  }

  return `${openDays.length} days open · varies by day`;
}

export type RestaurantOpenStatus = {
  isOpen: boolean;
  todayKey: DayKey;
  todaySchedule: DaySchedule;
  statusLabel: string;
  detailLabel: string;
};

const WEEKDAY_TO_KEY: Record<string, DayKey> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

export function getRestaurantOpenStatus(
  schedule: WeeklySchedule,
  timezone: string,
  now: Date = new Date(),
): RestaurantOpenStatus {
  let weekdayShort = "Mon";
  let hour = now.getHours();
  let minute = now.getMinutes();

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "Asia/Manila",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const weekdayPart = parts.find((p) => p.type === "weekday")?.value;
    const hourPart = Number(parts.find((p) => p.type === "hour")?.value);
    const minutePart = Number(parts.find((p) => p.type === "minute")?.value);

    if (weekdayPart && WEEKDAY_TO_KEY[weekdayPart]) {
      weekdayShort = weekdayPart;
    }
    if (!Number.isNaN(hourPart)) {
      hour = hourPart === 24 ? 0 : hourPart;
    }
    if (!Number.isNaN(minutePart)) {
      minute = minutePart;
    }
  } catch {
    // Fallback to local Date if timezone string is invalid
  }

  const todayKey = WEEKDAY_TO_KEY[weekdayShort] ?? "mon";
  const todaySchedule = schedule[todayKey];
  const currentMinutes = hour * 60 + minute;

  if (todaySchedule.is_open) {
    const openMinutes = toMinutes(todaySchedule.open_time);
    const closeMinutes = toMinutes(todaySchedule.close_time);

    const isWithinSameDay =
      closeMinutes > openMinutes &&
      currentMinutes >= openMinutes &&
      currentMinutes < closeMinutes;
    const isWithinOvernight =
      closeMinutes <= openMinutes &&
      (currentMinutes >= openMinutes || currentMinutes < closeMinutes);

    if (isWithinSameDay || isWithinOvernight) {
      return {
        isOpen: true,
        todayKey,
        todaySchedule,
        statusLabel: "Open now",
        detailLabel: `Closes at ${formatTime12h(todaySchedule.close_time)}`,
      };
    }

    if (closeMinutes > openMinutes && currentMinutes < openMinutes) {
      return {
        isOpen: false,
        todayKey,
        todaySchedule,
        statusLabel: "Closed",
        detailLabel: `Opens today at ${formatTime12h(todaySchedule.open_time)}`,
      };
    }
  }

  const todayIndex = DAY_ORDER.indexOf(todayKey);
  for (let offset = 1; offset <= 7; offset += 1) {
    const nextKey = DAY_ORDER[(todayIndex + offset) % 7];
    const nextSchedule = schedule[nextKey];
    if (nextSchedule.is_open) {
      const when = offset === 1 ? "tomorrow" : DAY_LABELS[nextKey].full;
      return {
        isOpen: false,
        todayKey,
        todaySchedule,
        statusLabel: "Closed",
        detailLabel: `Opens ${when} at ${formatTime12h(nextSchedule.open_time)}`,
      };
    }
  }

  return {
    isOpen: false,
    todayKey,
    todaySchedule,
    statusLabel: "Closed",
    detailLabel: "No open days scheduled",
  };
}
