import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema, type DB } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { addDays, todayVN } from "@/lib/dates";
import {
  META_DEFAULT_GRAPH_VERSION,
  META_MAX_POSTS,
  META_PAGE_DAILY,
  META_PAGE_RANGE,
  META_POST_INSIGHTS,
  META_POST_WINDOW_DAYS,
  META_SOURCE,
  describeGraphError,
  isInvalidMetric,
  lastNumber,
  linkClicksOf,
  postKeys,
  sumDaily,
  syncWindow,
  unixOf,
  urlKeys,
  type GraphErrorBody,
  type GraphInsight,
} from "@/lib/meta";

/**
 * Read-only Facebook Page connector. Pulls Page and post Insights with a Page token kept in
 * server environment variables (META_PAGE_TOKEN), never in the database or the browser.
 * It only performs GET requests: nothing is posted, edited or sent to Meta.
 */

export type MetaSyncReport = {
  ok: boolean;
  error?: string;
  page?: { id: string; name: string };
  window?: { from: string; to: string };
  channel: { metric: string; value: number; via: string }[];
  unavailable: string[];
  posts: { scanned: number; matched: number; stored: number };
  unmatched: { permalink: string; created: string }[];
};

export function metaConfigured() {
  return Boolean(process.env.META_PAGE_TOKEN);
}

class GraphError extends Error {
  constructor(
    message: string,
    public body: GraphErrorBody | null,
  ) {
    super(message);
  }
}

function graphClient(token: string) {
  const version = /^v\d+\.\d+$/.test(process.env.META_GRAPH_VERSION ?? "") ? process.env.META_GRAPH_VERSION! : META_DEFAULT_GRAPH_VERSION;
  const base = `https://graph.facebook.com/${version}`;
  return async function graph<T>(pathOrUrl: string, params: Record<string, string | number> = {}): Promise<T> {
    const url = pathOrUrl.startsWith("https://") ? new URL(pathOrUrl) : new URL(`${base}/${pathOrUrl.replace(/^\//, "")}`);
    if (url.hostname !== "graph.facebook.com") throw new GraphError("Unexpected host", null);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    url.searchParams.set("access_token", token);
    const res = await fetch(url, { method: "GET", cache: "no-store", signal: AbortSignal.timeout(15_000) });
    const body = (await res.json().catch(() => null)) as (T & GraphErrorBody) | null;
    if (!res.ok || !body || body.error) throw new GraphError(describeGraphError(res.status, body), body);
    return body;
  };
}

type Graph = ReturnType<typeof graphClient>;

/** Try candidate metric names in order; returns the first accepted plus its data. */
async function firstAccepted(
  graph: Graph,
  path: string,
  candidates: string[],
  params: Record<string, string | number>,
): Promise<{ name: string; data: GraphInsight[] } | null> {
  for (const name of candidates) {
    try {
      const res = await graph<{ data: GraphInsight[] }>(path, { ...params, metric: name });
      if (res.data?.length) return { name, data: res.data };
    } catch (err) {
      if (err instanceof GraphError && isInvalidMetric(err.body)) continue;
      throw err;
    }
  }
  return null;
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

type GraphPost = {
  id: string;
  permalink_url?: string;
  created_time: string;
  shares?: { count?: number };
  reactions?: { summary?: { total_count?: number } };
  comments?: { summary?: { total_count?: number } };
};

export async function runMetaSync(opts: { actorId: string | null; trigger: "cron" | "manual" }): Promise<MetaSyncReport> {
  const report: MetaSyncReport = { ok: false, channel: [], unavailable: [], posts: { scanned: 0, matched: 0, stored: 0 }, unmatched: [] };
  const db = await getDb();
  const token = process.env.META_PAGE_TOKEN;
  if (!token) {
    report.error = "Chưa cấu hình META_PAGE_TOKEN trên server.";
    return report;
  }
  const graph = graphClient(token);
  const today = todayVN();
  const win = syncWindow(today);
  report.window = win;

  try {
    // 1. Page
    const pageRef = process.env.META_PAGE_ID && /^\d+$/.test(process.env.META_PAGE_ID) ? process.env.META_PAGE_ID : "me";
    const page = await graph<{ id: string; name: string; followers_count?: number }>(pageRef, { fields: "id,name,followers_count" });
    report.page = { id: page.id, name: page.name };

    // 2. Page metrics for the month to date
    const channel: { metric: string; value: number; via: string }[] = [];
    if (typeof page.followers_count === "number") channel.push({ metric: "followers", value: page.followers_count, via: "followers_count" });
    const range = { since: win.from, until: addDays(win.to, 1) };
    for (const m of META_PAGE_DAILY) {
      const hit = await firstAccepted(graph, `${page.id}/insights`, m.candidates, { ...range, period: "day" });
      const sum = hit ? sumDaily(hit.data[0]?.values, win.from, win.to) : null;
      if (hit && sum) channel.push({ metric: m.metric, value: sum.value, via: hit.name });
      else report.unavailable.push(m.metric);
    }
    for (const m of META_PAGE_RANGE) {
      const hit = await firstAccepted(graph, `${page.id}/insights`, m.candidates, { ...range, period: "total_over_range" }).catch(() => null);
      const v = hit ? lastNumber(hit.data[0]?.values) : null;
      if (hit && v !== null) channel.push({ metric: m.metric, value: v, via: hit.name });
      else report.unavailable.push(m.metric);
    }
    report.channel = channel;

    // 3. Recent posts, matched to Hub content by published URL
    const posts: GraphPost[] = [];
    let next: string | null = `${page.id}/posts`;
    let params: Record<string, string | number> = {
      fields: "id,permalink_url,created_time,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)",
      since: unixOf(addDays(today, -META_POST_WINDOW_DAYS)),
      limit: 50,
    };
    while (next && posts.length < META_MAX_POSTS) {
      const res: { data: GraphPost[]; paging?: { next?: string } } = await graph(next, params);
      posts.push(...res.data);
      next = res.paging?.next ?? null;
      params = {};
    }
    report.posts.scanned = posts.length;

    const index = await contentUrlIndex(db);
    const matched: { post: GraphPost; contentId: string }[] = [];
    for (const p of posts) {
      const contentId = postKeys(p).map((k) => index.get(k)).find(Boolean);
      if (contentId) matched.push({ post: p, contentId });
      else if (report.unmatched.length < 30) report.unmatched.push({ permalink: p.permalink_url ?? p.id, created: p.created_time.slice(0, 10) });
    }
    report.posts.matched = matched.length;

    // Resolve which post metric names Meta accepts using the first matched post.
    const resolved: { field: (typeof META_POST_INSIGHTS)[number]["field"]; name: string }[] = [];
    if (matched.length) {
      for (const m of META_POST_INSIGHTS) {
        const hit = await firstAccepted(graph, `${matched[0].post.id}/insights`, m.candidates, { period: "lifetime" }).catch(() => null);
        if (hit) resolved.push({ field: m.field, name: hit.name });
      }
    }

    const rows: (typeof schema.contentMetrics.$inferInsert)[] = [];
    await pool(matched, 5, async ({ post, contentId }) => {
      const values: Partial<Record<"views" | "reach" | "linkClicks", number | null>> = {};
      if (resolved.length) {
        try {
          const res = await graph<{ data: GraphInsight[] }>(`${post.id}/insights`, { metric: resolved.map((r) => r.name).join(","), period: "lifetime" });
          for (const r of resolved) {
            const ins = res.data.find((d) => d.name === r.name);
            values[r.field] = r.field === "linkClicks" ? linkClicksOf(ins?.values) : lastNumber(ins?.values);
          }
        } catch {
          // Insights can be unavailable for some post types; keep the public counts.
        }
      }
      const reactions = post.reactions?.summary?.total_count ?? null;
      const comments = post.comments?.summary?.total_count ?? null;
      const shares = post.shares?.count ?? (reactions !== null ? 0 : null);
      const engagement = reactions !== null && comments !== null ? reactions + comments + (shares ?? 0) : null;
      rows.push({
        contentId,
        platform: "facebook",
        capturedAt: today,
        views: values.views ?? null,
        reach: values.reach ?? null,
        linkClicks: values.linkClicks ?? null,
        reactions,
        comments,
        shares,
        engagement,
        source: META_SOURCE,
      });
    });

    // 4. Store: one automatic record per metric per month, one automatic snapshot per post per day.
    await db.transaction(async (tx) => {
      for (const c of channel) {
        await tx
          .delete(schema.channelMetrics)
          .where(and(eq(schema.channelMetrics.platform, "facebook"), eq(schema.channelMetrics.metric, c.metric), eq(schema.channelMetrics.periodStart, win.from), eq(schema.channelMetrics.source, META_SOURCE)));
        await tx.insert(schema.channelMetrics).values({
          platform: "facebook",
          metric: c.metric,
          periodStart: win.from,
          periodEnd: win.to,
          value: c.value,
          source: META_SOURCE,
          note: `${page.name} · ${c.via}${c.metric === "followers" ? " (tại thời điểm lấy số)" : ""}. Ngày theo múi giờ của Meta [cần xác minh].`,
        });
      }
      for (const r of rows) {
        await tx
          .delete(schema.contentMetrics)
          .where(and(eq(schema.contentMetrics.contentId, r.contentId), eq(schema.contentMetrics.platform, "facebook"), eq(schema.contentMetrics.capturedAt, today), eq(schema.contentMetrics.source, META_SOURCE)));
      }
      for (let i = 0; i < rows.length; i += 200) await tx.insert(schema.contentMetrics).values(rows.slice(i, i + 200));
    });
    report.posts.stored = rows.length;
    report.ok = true;
  } catch (err) {
    report.error = err instanceof GraphError ? err.message : "Không kết nối được Meta. Hệ thống sẽ thử lại ở lần đồng bộ sau.";
    if (!(err instanceof GraphError)) console.error("[meta-sync]", err instanceof Error ? err.name : "error");
  }

  await logActivity(db, {
    actorId: opts.actorId,
    action: report.ok ? "meta.sync" : "meta.sync_failed",
    entityType: "integration",
    entityId: "meta",
    summary: report.ok
      ? `Đồng bộ Facebook (${opts.trigger === "cron" ? "tự động" : "thủ công"}): ${report.channel.length} chỉ số Page, ${report.posts.stored}/${report.posts.scanned} bài khớp nội dung`
      : `Đồng bộ Facebook thất bại: ${report.error}`,
    meta: { ...report, trigger: opts.trigger },
  });
  return report;
}

async function contentUrlIndex(db: DB) {
  const [items, versions] = await Promise.all([
    db.select({ id: schema.contentItems.id, url: schema.contentItems.publishedUrl }).from(schema.contentItems),
    db.select({ id: schema.contentVersions.contentId, url: schema.contentVersions.publishedUrl, platform: schema.contentVersions.platform }).from(schema.contentVersions),
  ]);
  const index = new Map<string, string>();
  for (const i of items) for (const k of urlKeys(i.url)) index.set(k, i.id);
  for (const v of versions) if (!v.platform || v.platform === "facebook") for (const k of urlKeys(v.url)) index.set(k, v.id);
  return index;
}

export async function lastMetaSync() {
  const db = await getDb();
  const [row] = await db
    .select({ action: schema.activityLog.action, meta: schema.activityLog.meta, createdAt: schema.activityLog.createdAt })
    .from(schema.activityLog)
    .where(and(eq(schema.activityLog.entityType, "integration"), eq(schema.activityLog.entityId, "meta")))
    .orderBy(desc(schema.activityLog.createdAt))
    .limit(1);
  if (!row) return null;
  return { at: row.createdAt, report: row.meta as unknown as MetaSyncReport & { trigger?: string } };
}
