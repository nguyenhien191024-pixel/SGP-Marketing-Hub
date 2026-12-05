/**
 * Maps rows from CSV/XLSX into content items. Accepts both the app's own export headers
 * and the column names used in SGP's Google Sheet "CONTENT CALENDAR"
 * (THÁNG, NGÀY, THỨ, DẠNG, PILLAR, ANGLE, TITLE, DEMO, ON AIR, LINK AIR, TRẠNG THÁI, FEEDBACK).
 * Pure module — unit tested.
 */

export const EXPORT_COLUMNS = [
  ["code", "Content ID"],
  ["title", "Title"],
  ["campaign", "Campaign"],
  ["pillar", "Pillar"],
  ["angle", "Angle"],
  ["topic", "Topic"],
  ["insight", "Customer Insight"],
  ["objective", "Objective"],
  ["funnelStage", "Funnel Stage"],
  ["markets", "Target Market"],
  ["platforms", "Platform"],
  ["format", "Format"],
  ["hook", "Hook"],
  ["caption", "Caption"],
  ["cta", "CTA"],
  ["hashtags", "Hashtag"],
  ["designBrief", "Design Brief"],
  ["motionBrief", "Motion Graphic Brief"],
  ["referenceLink", "Reference Link"],
  ["footageLink", "Footage"],
  ["assignee", "Assignee"],
  ["designer", "Designer"],
  ["editor", "Editor"],
  ["startDate", "Start Date"],
  ["deadline", "Deadline"],
  ["publishDate", "Publishing Date"],
  ["publishTime", "Publishing Time"],
  ["status", "Status"],
  ["priority", "Priority"],
  ["approvalStatus", "Approval Status"],
  ["feedback", "Feedback"],
  ["publishedUrl", "Published URL"],
  ["performanceNote", "Performance"],
  ["notes", "Notes"],
] as const;

export type ImportField = (typeof EXPORT_COLUMNS)[number][0];

const ALIASES: Record<string, ImportField> = {
  // SGP Google Sheet headers
  "ngày": "publishDate",
  "ngay": "publishDate",
  "dạng": "format",
  "dang": "format",
  "pillar": "pillar",
  "angle": "angle",
  "title": "title",
  "tiêu đề": "title",
  "demo (tham khảo)": "caption",
  "demo": "caption",
  "on air": "publishTime",
  "giờ đăng": "publishTime",
  "link air": "publishedUrl",
  "trạng thái": "status",
  "trang thai": "status",
  "feedback": "feedback",
  "hook": "hook",
  "cta": "cta",
};

function norm(h: string) {
  return h.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
}

export function mapHeaders(headers: string[]): (ImportField | null)[] {
  const byLabel = new Map<string, ImportField>(EXPORT_COLUMNS.map(([k, label]) => [norm(label), k]));
  for (const [k] of EXPORT_COLUMNS) byLabel.set(norm(k), k);
  return headers.map((h) => {
    const n = norm(h);
    return byLabel.get(n) ?? ALIASES[n] ?? null;
  });
}

/** Accepts YYYY-MM-DD, DD/MM/YYYY, D/M/YYYY, DD.MM.YYYY and Excel Date objects. */
export function parseDateCell(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())).toISOString().slice(0, 10);
  }
  const s = String(value).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(s);
  if (m) return iso(+m[3], +m[2], +m[1]);
  return null;
}

function iso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

export function parseTimeCell(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) {
    return `${String(value.getUTCHours()).padStart(2, "0")}:${String(value.getUTCMinutes()).padStart(2, "0")}`;
  }
  const m = /^(\d{1,2})[:hH.](\d{2})/.exec(String(value).trim());
  if (!m) return null;
  const h = +m[1];
  const min = +m[2];
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Maps free-text status (incl. SGP sheet values like "On Air") to a workflow key. */
export function mapStatus(value: unknown, known: { key: string; label: string }[]): string {
  const s = norm(String(value ?? ""));
  if (!s) return "planned";
  const direct = known.find((k) => norm(k.key) === s || norm(k.label) === s);
  if (direct) return direct.key;
  if (["on air", "đã đăng", "published", "done"].includes(s)) return "published";
  if (["processing", "đang làm", "in progress", "đang sản xuất"].includes(s)) return "writing";
  if (["chờ duyệt", "review", "pending"].includes(s)) return "internal_review";
  if (["idea", "ý tưởng"].includes(s)) return "idea";
  return "planned";
}

/** "P1. MÙA GỬI & LỊCH CHỐT" or "P1" → "P1" */
export function pillarCodeOf(value: unknown): string | null {
  const m = /^\s*(P\d+)\b/i.exec(String(value ?? ""));
  return m ? m[1].toUpperCase() : null;
}

export function splitCell(value: unknown): string[] {
  return String(value ?? "")
    .split(/[,;|\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function cellText(value: unknown, max = 20000): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "object" && value && "text" in value) return cellText((value as { text: unknown }).text, max);
  if (typeof value === "object" && value && "richText" in value) {
    return cellText(((value as { richText: { text: string }[] }).richText ?? []).map((r) => r.text).join(""), max);
  }
  if (typeof value === "object" && value && "hyperlink" in value) return cellText((value as { hyperlink: unknown }).hyperlink, max);
  const s = String(value).trim();
  return s ? s.slice(0, max) : null;
}
