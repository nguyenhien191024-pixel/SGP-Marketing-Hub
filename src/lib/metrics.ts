/**
 * Metric definitions, CSV header mapping and aggregation for Social Analytics and Campaigns.
 * Pure module (no server imports) — unit tested. Nothing here estimates or invents numbers:
 * every aggregate is computed from recorded, sourced rows only.
 */

export const METRIC_LABELS: Record<string, string> = {
  views: "Views",
  viewers: "Viewers",
  reach: "Reach",
  impressions: "Impressions",
  engagement: "Engagement",
  link_clicks: "Link clicks",
  new_followers: "Follower mới",
  followers: "Followers",
  inbox: "Inbox mới",
  leads: "Leads",
  posts: "Số bài đã đăng",
  reels: "Số Reel/Video đã đăng",
};

/** Page/channel-level metrics that can be entered per period. */
export const CHANNEL_METRICS = ["views", "viewers", "reach", "impressions", "engagement", "link_clicks", "new_followers", "followers", "inbox", "leads"] as const;

/** KPI metrics computed from the Content Calendar instead of entered numbers. */
export const COMPUTED_KPI_METRICS = ["posts", "reels"] as const;

export const KPI_METRICS = [...COMPUTED_KPI_METRICS, ...CHANNEL_METRICS] as const;

export const CONTENT_METRIC_FIELDS = [
  ["views", "Views"],
  ["reach", "Reach"],
  ["impressions", "Impressions"],
  ["engagement", "Engagement"],
  ["reactions", "Reactions"],
  ["comments", "Comments"],
  ["shares", "Shares"],
  ["saves", "Saves"],
  ["linkClicks", "Link clicks"],
  ["leads", "Leads (inbox/form)"],
] as const;
export type ContentMetricField = (typeof CONTENT_METRIC_FIELDS)[number][0];

export const CAMPAIGN_STATUSES = {
  planned: "Kế hoạch",
  active: "Đang chạy",
  paused: "Tạm dừng",
  done: "Đã kết thúc",
  cancelled: "Huỷ",
} as const;
export type CampaignStatus = keyof typeof CAMPAIGN_STATUSES;

/* ------------------------------------------------------------------ */
/* CSV import of per-content metrics                                   */
/* ------------------------------------------------------------------ */

export type MetricColumn = "code" | "url" | "platform" | "capturedAt" | "source" | ContentMetricField;

function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const HEADER_ALIASES: Record<MetricColumn, string[]> = {
  code: ["content id", "code", "ma", "ma noi dung", "id noi dung"],
  url: ["published url", "permalink", "link air", "link bai", "link bai dang", "url", "link"],
  platform: ["platform", "nen tang", "kenh"],
  capturedAt: ["captured at", "ngay do", "ngay lay so lieu", "ngay cap nhat", "date", "ngay"],
  source: ["source", "nguon", "nguon so lieu"],
  views: ["views", "luot xem", "video views", "plays"],
  reach: ["reach", "tiep can", "luot tiep can", "accounts reached"],
  impressions: ["impressions", "luot hien thi"],
  engagement: ["engagement", "engagements", "tuong tac", "luot tuong tac", "post engagement"],
  reactions: ["reactions", "likes", "luot thich", "cam xuc"],
  comments: ["comments", "binh luan"],
  shares: ["shares", "chia se", "luot chia se"],
  saves: ["saves", "luu", "luot luu"],
  linkClicks: ["link clicks", "link click", "clicks", "luot click"],
  leads: ["leads", "lead", "inbox", "tin nhan", "messaging conversations started"],
};

const ALIAS_LOOKUP = new Map<string, MetricColumn>();
for (const [col, aliases] of Object.entries(HEADER_ALIASES) as [MetricColumn, string[]][]) {
  for (const a of aliases) ALIAS_LOOKUP.set(a, col);
}

/** Maps each header cell to a known column (or null). The first occurrence of a column wins. */
export function mapMetricHeaders(headers: string[]): (MetricColumn | null)[] {
  const seen = new Set<MetricColumn>();
  return headers.map((h) => {
    const col = ALIAS_LOOKUP.get(norm(h ?? "")) ?? null;
    if (!col || seen.has(col)) return null;
    seen.add(col);
    return col;
  });
}

/**
 * Parses a whole-number count. Accepts "1234", "1,234", "1.234", "1 234".
 * Returns null for an empty cell and NaN for anything that is not a plain count
 * (decimals, negatives, "1.2K") so the row is rejected rather than guessed.
 */
export function parseCount(cell: unknown): number | null {
  if (cell === null || cell === undefined) return null;
  if (typeof cell === "number") return Number.isInteger(cell) && cell >= 0 ? cell : Number.NaN;
  const s = String(cell).trim();
  if (s === "" || s === "-" || s === "—") return null;
  if (/^\d+$/.test(s)) return Number(s);
  if (/^\d{1,3}([.,\s]\d{3})+$/.test(s)) return Number(s.replace(/[.,\s]/g, ""));
  return Number.NaN;
}

/** Accepts YYYY-MM-DD, DD/MM/YYYY and DD-MM-YYYY. */
export function parseMetricDate(cell: unknown): string | null {
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) return cell.toISOString().slice(0, 10);
  const s = String(cell ?? "").trim();
  let y: number, m: number, d: number;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else {
    match = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (!match) return null;
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** Extracts SGP-0001 style codes. */
export function parseContentCode(cell: unknown): number | null {
  const m = String(cell ?? "").trim().match(/^SGP-?0*(\d{1,7})$/i);
  return m ? Number(m[1]) : null;
}

/** Normalises a post URL for matching (drops protocol, www, query, hash and trailing slash). */
export function normalizeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return `${u.hostname.replace(/^www\.|^m\./, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return null;
  }
}

export type ParsedMetricRow = {
  code: number | null;
  url: string | null;
  platform: string | null;
  capturedAt: string | null;
  source: string | null;
  values: Partial<Record<ContentMetricField, number | null>>;
};

export function readMetricRow(row: unknown[], columns: (MetricColumn | null)[]): { ok: true; row: ParsedMetricRow } | { ok: false; reason: string } {
  const out: ParsedMetricRow = { code: null, url: null, platform: null, capturedAt: null, source: null, values: {} };
  const metricFields = new Set<string>(CONTENT_METRIC_FIELDS.map(([k]) => k));
  for (let i = 0; i < columns.length; i++) {
    const col = columns[i];
    if (!col) continue;
    const cell = row[i];
    if (col === "code") out.code = parseContentCode(cell);
    else if (col === "url") out.url = String(cell ?? "").trim() || null;
    else if (col === "platform") out.platform = norm(String(cell ?? "")).replace(/\s+/g, "_") || null;
    else if (col === "capturedAt") {
      const raw = String(cell ?? "").trim();
      if (raw) {
        out.capturedAt = parseMetricDate(cell);
        if (!out.capturedAt) return { ok: false, reason: `Ngày đo không hợp lệ: “${raw.slice(0, 30)}”` };
      }
    } else if (col === "source") out.source = String(cell ?? "").trim().slice(0, 200) || null;
    else if (metricFields.has(col)) {
      const n = parseCount(cell);
      if (Number.isNaN(n)) return { ok: false, reason: `Cột ${col}: “${String(cell).slice(0, 20)}” không phải số nguyên` };
      out.values[col as ContentMetricField] = n;
    }
  }
  if (out.code === null && !out.url) return { ok: false, reason: "Thiếu mã nội dung (SGP-0001) hoặc link bài đăng" };
  if (Object.values(out.values).every((v) => v === null || v === undefined)) return { ok: false, reason: "Không có số liệu nào" };
  return { ok: true, row: out };
}

/* ------------------------------------------------------------------ */
/* Aggregation                                                          */
/* ------------------------------------------------------------------ */

export type MetricSnapshot = {
  contentId: string;
  platform: string;
  capturedAt: string;
  createdAt?: string | Date;
} & Partial<Record<ContentMetricField, number | null>>;

/** Metrics are cumulative snapshots: keep the latest one per content × platform. */
export function latestSnapshots<T extends MetricSnapshot>(rows: T[]): T[] {
  const best = new Map<string, T>();
  for (const r of rows) {
    const key = `${r.contentId}|${r.platform}`;
    const cur = best.get(key);
    const stamp = (x: T) => `${x.capturedAt}|${x.createdAt ? new Date(x.createdAt).toISOString() : ""}`;
    if (!cur || stamp(r) > stamp(cur)) best.set(key, r);
  }
  return [...best.values()];
}

export type Totals = {
  /** content items with at least one snapshot */
  posts: number;
  views: number;
  reach: number;
  engagement: number;
  linkClicks: number;
  leads: number;
  /** engagement and views summed only over snapshots that have both, for a like-for-like rate */
  rateEngagement: number;
  rateViews: number;
};

export function emptyTotals(): Totals {
  return { posts: 0, views: 0, reach: 0, engagement: 0, linkClicks: 0, leads: 0, rateEngagement: 0, rateViews: 0 };
}

export function addSnapshot(t: Totals, s: Partial<Record<ContentMetricField, number | null>>): Totals {
  t.views += s.views ?? 0;
  t.reach += s.reach ?? 0;
  t.engagement += s.engagement ?? 0;
  t.linkClicks += s.linkClicks ?? 0;
  t.leads += s.leads ?? 0;
  if (s.views && s.engagement !== null && s.engagement !== undefined) {
    t.rateEngagement += s.engagement;
    t.rateViews += s.views;
  }
  return t;
}

/** Engagement ÷ Views, only over snapshots that recorded both. null when not computable. */
export function engagementRate(t: Pick<Totals, "rateEngagement" | "rateViews">): number | null {
  return t.rateViews > 0 ? t.rateEngagement / t.rateViews : null;
}

/** Groups latest snapshots by a dimension of their content item. */
export function groupTotals<S extends MetricSnapshot>(snapshots: S[], keyOf: (s: S) => string | null): Map<string, Totals> {
  const out = new Map<string, Totals>();
  const counted = new Map<string, Set<string>>();
  for (const s of snapshots) {
    const key = keyOf(s) ?? "";
    const t = out.get(key) ?? emptyTotals();
    addSnapshot(t, s);
    const ids = counted.get(key) ?? new Set<string>();
    ids.add(s.contentId);
    counted.set(key, ids);
    t.posts = ids.size;
    out.set(key, t);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* KPI                                                                 */
/* ------------------------------------------------------------------ */

export type ChannelRecord = { platform: string; metric: string; periodStart: string; periodEnd: string; value: number; source: string };

/**
 * The recorded value for a month: the record fully inside the month with the latest end date
 * (channel numbers are month-to-date snapshots, so summing them would double count).
 */
export function monthValue(records: ChannelRecord[], platform: string, metric: string, from: string, to: string): ChannelRecord | null {
  return (
    records
      .filter((r) => r.platform === platform && r.metric === metric && r.periodStart >= from && r.periodEnd <= to)
      .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.periodStart.localeCompare(a.periodStart))[0] ?? null
  );
}

/** Linear pace: what the target would be by `asOf` if spread evenly over the period. */
export function linearPace(target: number, from: string, to: string, asOf: string): number | null {
  if (asOf < from) return 0;
  if (asOf >= to) return target;
  const day = 86_400_000;
  const total = (Date.parse(to) - Date.parse(from)) / day + 1;
  const elapsed = (Date.parse(asOf) - Date.parse(from)) / day + 1;
  return Math.round((target * elapsed) / total);
}

export function progressPct(actual: number | null, target: number): number | null {
  if (actual === null || target <= 0) return null;
  return Math.round((actual / target) * 100);
}
