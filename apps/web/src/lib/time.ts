import {
  differenceInCalendarDays,
  format,
  isSameYear,
  parseISO,
} from "date-fns";

/**
 * Format an ISO date string as a short relative time, e.g. `"3 min ago"`,
 * `"18 hours ago"`, `"6 days ago"`.
 *
 * @param iso - An ISO-8601 date string (or null/undefined).
 * @param now - The current time (defaults to the clock).
 * @returns A relative time string, or `"—"` when nullish/invalid.
 */
export function relativeTime(
  iso: string | null | undefined,
  now: number = Date.now(),
): string {
  if (!iso) return "—";
  const minutes = Math.floor((now - parseISO(iso).getTime()) / 60_000);
  if (Number.isNaN(minutes)) return "—";
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

/**
 * Format an ISO date string as an absolute, human-readable timestamp, e.g.
 * `"Jun 14, 2026, 2:30 PM"`.
 *
 * @param iso - An ISO-8601 date string (or null/undefined).
 * @returns An absolute date string, or `"—"` when nullish/invalid.
 */
export function absoluteTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(parseISO(iso), "MMM d, yyyy, h:mm a");
  } catch {
    return "—";
  }
}

/** The time of day an ISO date falls at, e.g. `"2:30 PM"`. */
export function timeOfDay(iso: string): string {
  return format(parseISO(iso), "h:mm a");
}

/** The day an ISO date falls on, as a heading: `"Today"`, `"Sunday, June 14"`. */
export function dayName(iso: string, now: number = Date.now()): string {
  const date = parseISO(iso);
  const ago = differenceInCalendarDays(now, date);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return format(date, isSameYear(date, now) ? "EEEE, MMMM d" : "MMMM d, yyyy");
}

/**
 * Format an ISO date string as a short time, e.g. `"14:30:05"`, suitable for log
 * line gutters.
 *
 * @param iso - An ISO-8601 date string (or null/undefined).
 * @returns A `HH:mm:ss` string, or `"--:--:--"` when nullish/invalid.
 */
export function logTime(iso: string | null | undefined): string {
  if (!iso) return "--:--:--";
  try {
    return format(parseISO(iso), "HH:mm:ss");
  } catch {
    return "--:--:--";
  }
}

/**
 * What to call a cost period in a sentence. The API bills by calendar month, so
 * a period that is still open is "this month"; one that ends now is a trailing
 * window and is named by its length.
 */
export function periodName(
  period: { periodStart: string; periodEnd: string },
  now: number = Date.now(),
): string {
  const start = new Date(period.periodStart).getTime();
  const end = new Date(period.periodEnd).getTime();
  if (end > now) return "this month";
  return `in the last ${utcDays(start, end).length} days`;
}

/** Every UTC day a period touches, as the instant each one starts. */
export function utcDays(start: number, end: number): number[] {
  const day = 86_400_000;
  const first = Math.floor(start / day) * day;
  const count = Math.max(1, Math.ceil((end - first) / day));
  return Array.from({ length: count }, (_, i) => first + i * day);
}
