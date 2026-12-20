/** Local-time calendar helpers. All dates are ISO calendar days (YYYY-MM-DD). */

const pad = (value: number) => String(value).padStart(2, "0");

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function todayISO(now = new Date()): string {
  return toISODate(now);
}

export function addDaysISO(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function addMonthsISO(iso: string, delta: number): string {
  const date = parseISODate(iso);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + delta);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toISODate(date);
}

export function startOfMonthISO(iso: string): string {
  return `${iso.slice(0, 8)}01`;
}

export function endOfMonthISO(iso: string): string {
  const date = parseISODate(iso);
  return toISODate(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

export function daysInMonthOf(iso: string): number {
  const date = parseISODate(iso);
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function monthKeyOf(iso: string): string {
  return iso.slice(0, 7);
}

export function monthKeyFromDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function monthKeyToISO(key: string): string {
  return `${key}-01`;
}

export function shiftMonthKey(key: string, delta: number): string {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return monthKeyFromDate(date);
}

export function monthLabel(
  key: string,
  options: { long?: boolean; withYear?: boolean; short?: boolean } = {},
): string {
  const [year, month] = key.split("-").map(Number);
  const date = new Date(year, month - 1, 1);
  if (options.long) {
    return date.toLocaleDateString("en-US", {
      month: "long",
      year: options.withYear === false ? undefined : "numeric",
    });
  }
  if (options.withYear) {
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  return date.toLocaleDateString("en-US", { month: options.short ? "short" : "short" });
}

export function lastMonthKeys(count: number, now = new Date()): string[] {
  const current = monthKeyFromDate(now);
  const keys: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    keys.push(shiftMonthKey(current, -offset));
  }
  return keys;
}

export function monthKeysBetween(startKey: string, endKey: string): string[] {
  const keys: string[] = [];
  let cursor = startKey;
  let guard = 0;
  while (cursor <= endKey && guard < 600) {
    keys.push(cursor);
    cursor = shiftMonthKey(cursor, 1);
    guard += 1;
  }
  return keys;
}

export function formatDateShort(iso: string): string {
  return parseISODate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatDateMedium(iso: string): string {
  return parseISODate(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateLong(iso: string): string {
  return parseISODate(iso).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatWeekdayShort(iso: string): string {
  return parseISODate(iso).toLocaleDateString("en-US", { weekday: "short" });
}

export function formatDayHeading(iso: string, today = todayISO()): string {
  if (iso === today) return "Today";
  if (iso === addDaysISO(today, -1)) return "Yesterday";
  const date = parseISODate(iso);
  const sameYear = date.getFullYear() === parseISODate(today).getFullYear();
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  });
}

export function formatTopbarDate(now = new Date()): string {
  return now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Number of calendar months elapsed in the year, including a fractional current month. */
export function monthsElapsedInYear(now = new Date()): number {
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return now.getMonth() + now.getDate() / daysInMonth;
}

/** Days between two ISO dates (b - a), in whole days. */
export function daysBetween(a: string, b: string): number {
  const start = parseISODate(a).getTime();
  const end = parseISODate(b).getTime();
  return Math.round((end - start) / 86_400_000);
}

export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Monday-based weekday index: 0 = Monday ... 6 = Sunday. */
export function weekdayIndex(iso: string): number {
  const day = parseISODate(iso).getDay();
  return (day + 6) % 7;
}
