// ───────────────────────────────────────────────────────────────────────────
// Date Utilities — daysBetween, addDays, halfMonthKey, parseISO, etc.
// ───────────────────────────────────────────────────────────────────────────

/** Parse an ISO date string (YYYY-MM-DD) into a Date at local midnight. */
export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Format a Date as ISO 8601 (YYYY-MM-DD). */
export function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Whole-day difference: b − a (returns negative if b < a). */
export function daysBetween(a: string | Date, b: string | Date): number {
  const da = typeof a === "string" ? parseISO(a) : a;
  const db = typeof b === "string" ? parseISO(b) : b;
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

/** Add (or subtract) days to a Date and return a new Date. */
export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Add (or subtract) days to an ISO date string and return a new ISO string. */
export function addDaysISO(iso: string, days: number): string {
  return toISO(addDays(parseISO(iso), days));
}

/** Return which half of the month a date falls into: 1 = days 1–15, 2 = days 16+. */
export function halfOfMonth(date: Date): 1 | 2 {
  return date.getDate() <= 15 ? 1 : 2;
}

/** Build a key string for a half-month bucket. */
export function halfMonthKey(month: number, half: 1 | 2): string {
  return `${month}-${half}`;
}

/**
 * Walk through every half-month bucket touched by [startISO, endISO].
 * Yields { month, half, daysInBucket } for each bucket.
 */
export function* iterateHalfMonths(
  startISO: string,
  endISO: string,
): Generator<{ month: number; half: 1 | 2; daysInBucket: number }> {
  const start = parseISO(startISO);
  const end = parseISO(endISO);
  let cursor = new Date(start);
  while (cursor <= end) {
    const month = cursor.getMonth() + 1;
    const half = halfOfMonth(cursor);
    // Find end of this half-month bucket
    const bucketEnd = endOfHalfMonth(cursor);
    const realEnd = bucketEnd > end ? end : bucketEnd;
    const days = daysBetween(cursor, realEnd) + 1;
    yield { month, half, daysInBucket: days };
    cursor = addDays(realEnd, 1);
  }
}

/** Return a Date pointing to the last day of the half-month containing `date`. */
export function endOfHalfMonth(date: Date): Date {
  const d = new Date(date);
  const day = d.getDate();
  if (day <= 15) {
    d.setDate(15);
  } else {
    // Last day of month
    d.setMonth(d.getMonth() + 1, 0);
  }
  return d;
}

/** Build a human-readable date range like "Mar 1 – Mar 10, 2027". */
export function formatDateRange(startISO: string, endISO: string): string {
  const s = parseISO(startISO);
  const e = parseISO(endISO);
  const sFmt = s.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const eFmt = e.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${sFmt} – ${eFmt}`;
}

/** Short month name for a month number 1–12. */
export function monthName(m: number): string {
  return (
    [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ][m - 1] || ""
  );
}

/** Build a date range string for a festival given its month/day/duration. */
export function festivalDateRange(
  month: number,
  day: number | null,
  duration: number,
): string {
  if (day === null) {
    return `${monthName(month)} (~${duration}d)`;
  }
  const start = new Date(2027, month - 1, day);
  const end = addDays(start, duration - 1);
  return `${monthName(month)} ${day}–${end.getDate()}`;
}
