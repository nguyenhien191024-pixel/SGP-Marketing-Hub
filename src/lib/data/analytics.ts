import "server-only";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { listContent, type ContentRow } from "./content";
import { PUBLISHED_STATUSES } from "@/lib/workflow";
import { addMonths, endOfMonth, startOfMonth, todayVN } from "@/lib/dates";
import {
  COMPUTED_KPI_METRICS,
  engagementRate,
  groupTotals,
  latestSnapshots,
  linearPace,
  monthValue,
  progressPct,
  type ChannelRecord,
  type Totals,
} from "@/lib/metrics";

export type Snapshot = typeof schema.contentMetrics.$inferSelect;

/** Latest metric snapshot per content × platform for the given content ids. */
export async function snapshotsFor(contentIds: string[], platform?: string): Promise<Snapshot[]> {
  if (!contentIds.length) return [];
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.contentMetrics)
    .where(and(inArray(schema.contentMetrics.contentId, contentIds), platform ? eq(schema.contentMetrics.platform, platform) : undefined));
  return latestSnapshots(rows);
}

const isPublished = (r: ContentRow) => PUBLISHED_STATUSES.includes(r.status);
const isVideo = (r: ContentRow) => ["Reel", "Video", "Motion"].includes(r.format ?? "");

export type Dimension = "pillar" | "format" | "funnel" | "platform" | "campaign";

export async function getAnalytics({ month, platform, by }: { month: string; platform?: string; by: Dimension }) {
  const db = await getDb();
  const from = startOfMonth(`${month}-01`);
  const to = endOfMonth(from);
  const today = todayVN();
  const historyFrom = addMonths(from, -11);

  const [rows, channel, kpis, history] = await Promise.all([
    listContent({ from, to, platform }),
    db
      .select()
      .from(schema.channelMetrics)
      .where(and(lte(schema.channelMetrics.periodStart, to), gte(schema.channelMetrics.periodEnd, from), platform ? eq(schema.channelMetrics.platform, platform) : undefined))
      .orderBy(asc(schema.channelMetrics.platform), asc(schema.channelMetrics.metric), desc(schema.channelMetrics.periodEnd)),
    db
      .select()
      .from(schema.kpiTargets)
      .where(and(eq(schema.kpiTargets.period, month), platform ? eq(schema.kpiTargets.platform, platform) : undefined))
      .orderBy(asc(schema.kpiTargets.platform), asc(schema.kpiTargets.metric)),
    db
      .select({
        platform: schema.channelMetrics.platform,
        metric: schema.channelMetrics.metric,
        periodStart: schema.channelMetrics.periodStart,
        periodEnd: schema.channelMetrics.periodEnd,
        value: schema.channelMetrics.value,
        source: schema.channelMetrics.source,
      })
      .from(schema.channelMetrics)
      .where(and(gte(schema.channelMetrics.periodStart, historyFrom), lte(schema.channelMetrics.periodEnd, to), platform ? eq(schema.channelMetrics.platform, platform) : undefined))
      .orderBy(asc(schema.channelMetrics.periodStart)),
  ]);

  const published = rows.filter(isPublished);
  const snapshots = await snapshotsFor(published.map((r) => r.id), platform);
  const itemOf = new Map(rows.map((r) => [r.id, r]));

  // KPI vs actual. Counts come from the Content Calendar; other metrics from recorded channel numbers.
  const records: ChannelRecord[] = channel.map((c) => ({ ...c, value: Number(c.value) }));
  const kpiRows = kpis.map((k) => {
    let actual: number | null = null;
    let basis = "";
    if ((COMPUTED_KPI_METRICS as readonly string[]).includes(k.metric)) {
      const list = published.filter((r) => r.platforms.includes(k.platform) && (k.metric === "posts" || isVideo(r)));
      actual = list.length;
      basis = "Đếm từ Content Calendar (trạng thái Published/Tracking)";
    } else {
      const rec = monthValue(records, k.platform, k.metric, from, to);
      if (rec) {
        actual = rec.value;
        basis = `${rec.periodStart} → ${rec.periodEnd} · ${rec.source}`;
      }
    }
    const pace = linearPace(Number(k.target), from, to, today);
    return { ...k, target: Number(k.target), actual, basis, pace, pct: progressPct(actual, Number(k.target)) };
  });

  // Breakdown by the chosen dimension (latest snapshot per content × platform).
  const keyOf = (s: Snapshot) => {
    const r = itemOf.get(s.contentId);
    if (!r) return null;
    switch (by) {
      case "pillar":
        return r.pillarId;
      case "format":
        return r.format;
      case "funnel":
        return r.funnelStage;
      case "campaign":
        return r.campaignId;
      default:
        return s.platform;
    }
  };
  const grouped = groupTotals(snapshots, keyOf);
  const breakdown = [...grouped.entries()]
    .map(([key, t]) => ({ key, ...t, rate: engagementRate(t) }))
    .sort((a, b) => b.views - a.views || b.engagement - a.engagement);

  // Per-content ranking (sum across platforms), ranked by engagement rate when computable.
  const perContent = groupTotals(snapshots, (s) => s.contentId);
  const ranked = [...perContent.entries()]
    .map(([id, t]) => ({ item: itemOf.get(id)!, totals: t as Totals, rate: engagementRate(t) }))
    .filter((x) => x.item);
  const withRate = ranked.filter((x) => x.rate !== null && x.totals.rateViews >= 100);
  const top = [...withRate].sort((a, b) => b.rate! - a.rate!).slice(0, 5);
  const bottom = [...withRate].sort((a, b) => a.rate! - b.rate!).filter((x) => !top.includes(x)).slice(0, 5);

  const measured = new Set(snapshots.map((s) => s.contentId));
  const missing = published.filter((r) => !measured.has(r.id));

  const sources = published.length
    ? await db
        .select({ source: schema.contentMetrics.source, createdAt: schema.contentMetrics.createdAt })
        .from(schema.contentMetrics)
        .where(inArray(schema.contentMetrics.contentId, published.map((r) => r.id)))
    : [];
  const stampTimes = [...channel.map((c) => new Date(c.createdAt).getTime()), ...sources.map((s) => new Date(s.createdAt).getTime())];
  const recent = published.length
    ? await db
        .select()
        .from(schema.contentMetrics)
        .where(inArray(schema.contentMetrics.contentId, published.map((r) => r.id)))
        .orderBy(desc(schema.contentMetrics.createdAt))
        .limit(30)
    : [];

  return {
    from,
    to,
    today,
    counts: { planned: rows.length, published: published.length, measured: measured.size, missing: missing.length },
    kpiRows,
    channel,
    history: history.map((h) => ({ ...h, value: Number(h.value) })),
    breakdown,
    top,
    bottom,
    missing: missing.slice(0, 20),
    recent: recent.map((m) => ({ ...m, item: itemOf.get(m.contentId) })),
    stamp: {
      sources: [...channel.map((c) => c.source), ...sources.map((s) => s.source)],
      at: stampTimes.length ? new Date(Math.max(...stampTimes)) : null,
    },
  };
}
