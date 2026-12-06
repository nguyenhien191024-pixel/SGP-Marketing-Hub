/**
 * Pure helpers for the read-only Meta (Facebook Page) connector.
 * No network or database access here — see src/server/meta-sync.ts.
 *
 * Meta renames/deprecates Insights metrics regularly, so every Hub metric lists
 * candidate Graph metric names in order of preference. The first one Meta accepts is used;
 * if none is accepted the Hub metric is reported as "not available" instead of guessed.
 */
import { addDays, parseISODate } from "./dates";
import { normalizeUrl } from "./metrics";

export const META_SOURCE = "Meta Graph API (tự động)";
export const META_DEFAULT_GRAPH_VERSION = "v24.0";
/** Posts published within this many days are re-measured on every sync. */
export const META_POST_WINDOW_DAYS = 35;
export const META_MAX_POSTS = 150;

/** Page-level metrics that are additive per day: month value = sum of daily values. */
export const META_PAGE_DAILY: { metric: string; candidates: string[] }[] = [
  { metric: "views", candidates: ["page_media_view", "page_impressions"] },
  { metric: "engagement", candidates: ["page_post_engagements"] },
  { metric: "new_followers", candidates: ["page_daily_follows_unique", "page_daily_follows", "page_fan_adds_unique"] },
];

/** Unique-audience metric: daily values must not be summed, only a range total is valid. */
export const META_PAGE_RANGE: { metric: string; candidates: string[] }[] = [
  { metric: "reach", candidates: ["page_total_media_view_unique", "page_impressions_unique"] },
];

/** Post-level insights (lifetime). */
export const META_POST_INSIGHTS: { field: "views" | "reach" | "linkClicks"; candidates: string[] }[] = [
  { field: "views", candidates: ["post_media_view", "post_impressions"] },
  { field: "reach", candidates: ["post_total_media_view_unique", "post_impressions_unique"] },
  { field: "linkClicks", candidates: ["post_clicks_by_type"] },
];

export type GraphInsight = {
  name: string;
  period?: string;
  values?: { value: unknown; end_time?: string }[];
};

/**
 * Meta daily values carry end_time = the *end* of the day (midnight, Page timezone),
 * e.g. 2026-12-02T08:00:00+0000 is the value for 2026-12-01.
 */
export function dayOfEndTime(endTime: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(endTime);
  if (!m) return null;
  return addDays(m[1], -1);
}

/** Sum numeric daily values whose day lies in [from, to]. Null when Meta returned no day in range. */
export function sumDaily(values: GraphInsight["values"], from: string, to: string): { value: number; days: number } | null {
  let value = 0;
  let days = 0;
  for (const v of values ?? []) {
    const day = v.end_time ? dayOfEndTime(v.end_time) : null;
    if (!day || day < from || day > to) continue;
    if (typeof v.value !== "number" || !Number.isFinite(v.value)) continue;
    value += v.value;
    days += 1;
  }
  return days ? { value, days } : null;
}

/** Last numeric value of an insight (lifetime / total_over_range metrics). */
export function lastNumber(values: GraphInsight["values"]): number | null {
  const list = values ?? [];
  for (let i = list.length - 1; i >= 0; i--) {
    const v = list[i].value;
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

/** post_clicks_by_type → { "link clicks": n, ... } */
export function linkClicksOf(values: GraphInsight["values"]): number | null {
  const v = values?.at(-1)?.value;
  if (!v || typeof v !== "object") return null;
  const n = (v as Record<string, unknown>)["link clicks"];
  return typeof n === "number" ? n : 0;
}

/** Keys a post can be recognised by: normalised URL, numeric ids and pfbid tokens in the URL. */
export function urlKeys(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const keys = new Set<string>();
  const n = normalizeUrl(raw);
  if (n) keys.add(`u:${n}`);
  for (const id of raw.match(/\d{9,}/g) ?? []) keys.add(`id:${id}`);
  for (const p of raw.match(/pfbid[0-9A-Za-z]+/g) ?? []) keys.add(`pf:${p.toLowerCase()}`);
  return [...keys];
}

/** Keys of a Graph post: its permalink plus the post id part of "PAGEID_POSTID". */
export function postKeys(post: { id: string; permalink_url?: string | null }): string[] {
  const keys = new Set(urlKeys(post.permalink_url));
  const postPart = post.id.includes("_") ? post.id.split("_")[1] : post.id;
  if (/^\d{9,}$/.test(postPart)) keys.add(`id:${postPart}`);
  return [...keys];
}

/** Window for page metrics: month-to-date up to yesterday (VN). On the 1st it closes the previous month. */
export function syncWindow(todayVN: string): { from: string; to: string } {
  const to = addDays(todayVN, -1);
  return { from: `${to.slice(0, 8)}01`, to };
}

export function unixOf(day: string): number {
  return Math.floor(parseISODate(day).getTime() / 1000);
}

export type GraphErrorBody = { error?: { message?: string; code?: number; error_subcode?: number; type?: string } };

/** Readable Vietnamese error, never echoing tokens. */
export function describeGraphError(status: number, body: GraphErrorBody | null): string {
  const e = body?.error;
  const code = e?.code;
  if (code === 190) return "Token Meta không hợp lệ hoặc đã hết hạn. Tạo token mới và cập nhật META_PAGE_TOKEN trên Vercel.";
  if (code === 10 || code === 200 || (code !== undefined && code >= 200 && code < 300))
    return "Token thiếu quyền đọc số liệu Page (cần read_insights, pages_read_engagement).";
  if (code === 4 || code === 17 || code === 32 || code === 613) return "Meta đang giới hạn số lần gọi API. Hệ thống sẽ thử lại ở lần đồng bộ sau.";
  const msg = (e?.message ?? `HTTP ${status}`).replace(/access_token=[^&\s]+/g, "access_token=***").slice(0, 200);
  return `Meta trả lỗi${code ? ` #${code}` : ""}: ${msg}`;
}

/** Error code meaning "this metric name is not valid" — try the next candidate. */
export function isInvalidMetric(body: GraphErrorBody | null): boolean {
  return body?.error?.code === 100;
}
