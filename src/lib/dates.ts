import { TIMEZONE } from "./constants";

/** Today's date (YYYY-MM-DD) in Asia/Ho_Chi_Minh, independent of server timezone. */
export function todayVN(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseISODate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(value: string, days: number): string {
  const d = parseISODate(value);
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d);
}

export function addMonths(value: string, months: number): string {
  const d = parseISODate(value);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return toISODate(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseISODate(a).getTime() - parseISODate(b).getTime()) / 86_400_000);
}

/** Monday-based week start */
export function startOfWeek(value: string): string {
  const d = parseISODate(value);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(value, -dow);
}

export function startOfMonth(value: string): string {
  return value.slice(0, 8) + "01";
}

export function endOfMonth(value: string): string {
  const d = parseISODate(startOfMonth(value));
  return toISODate(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

/** 6x7 grid of dates covering the month of `value`, weeks starting Monday. */
export function monthGrid(value: string): string[] {
  const first = startOfWeek(startOfMonth(value));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
export function weekdayLabel(value: string): string {
  return WEEKDAYS[parseISODate(value).getUTCDay()];
}

export function formatDate(value: string | null | undefined, withWeekday = false): string {
  if (!value) return "—";
  const [y, m, d] = value.split("-");
  const base = `${d}/${m}/${y}`;
  return withWeekday ? `${weekdayLabel(value)}, ${base}` : base;
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "—";
  const [, m, d] = value.split("-");
  return `${d}/${m}`;
}

export function monthLabel(value: string): string {
  const [y, m] = value.split("-");
  return `Tháng ${Number(m)}/${y}`;
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toISODate(parseISODate(value)) === value;
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
