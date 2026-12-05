import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { listContent, type ContentFilters } from "./content";
import { isOverdue, IN_PRODUCTION_STATUSES, PUBLISHED_STATUSES } from "@/lib/workflow";
import { addDays, todayVN } from "@/lib/dates";

export async function getDashboard(filters: ContentFilters & { from: string; to: string }, userId: string) {
  const db = await getDb();
  const today = todayVN();
  const [rows, statuses, pillars, campaigns, allOpen] = await Promise.all([
    listContent(filters),
    db.select().from(schema.workflowStatuses),
    db.select().from(schema.pillars).where(eq(schema.pillars.status, "active")),
    db
      .select()
      .from(schema.campaigns)
      .where(and(lte(schema.campaigns.startDate, filters.to), gte(schema.campaigns.endDate, filters.from))),
    // Overdue / priority work is not limited to the selected period.
    listContent({ ...filters, from: undefined, to: undefined }),
  ]);

  const published = rows.filter((r) => PUBLISHED_STATUSES.includes(r.status));
  const inProduction = rows.filter((r) => IN_PRODUCTION_STATUSES.includes(r.status));
  const pendingApproval = rows.filter((r) => r.approvalStatus === "pending");
  const overdueAll = allOpen.filter((r) => isOverdue(r, today, statuses));

  const upcoming = allOpen
    .filter((r) => r.publishDate && r.publishDate >= today && r.publishDate <= addDays(today, 14) && !PUBLISHED_STATUSES.includes(r.status))
    .slice(0, 10);

  const mine = allOpen
    .filter((r) => [r.assigneeId, r.designerId, r.editorId].includes(userId))
    .filter((r) => !statuses.find((s) => s.key === r.status)?.isDone)
    .sort((a, b) => (a.deadline ?? a.publishDate ?? "9999").localeCompare(b.deadline ?? b.publishDate ?? "9999"))
    .slice(0, 8);

  const total = rows.length;
  const distribution = pillars
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((p) => {
      const count = rows.filter((r) => r.pillarId === p.id).length;
      return {
        id: p.id,
        label: p.code,
        name: p.name,
        color: p.color,
        target: p.targetShare,
        actual: total ? Math.round((count / total) * 100) : 0,
        count,
      };
    });
  const unassignedPillar = rows.filter((r) => !r.pillarId).length;

  const byStatus = statuses
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((s) => ({ key: s.key, label: s.label, color: s.color, count: rows.filter((r) => r.status === s.key).length }));

  // Performance: only real, sourced numbers. Never fabricate.
  const ids = rows.map((r) => r.id);
  const metrics = ids.length
    ? await db
        .select({
          contentId: schema.contentMetrics.contentId,
          platform: schema.contentMetrics.platform,
          views: sql<number>`max(${schema.contentMetrics.views})`,
          reach: sql<number>`max(${schema.contentMetrics.reach})`,
          impressions: sql<number>`max(${schema.contentMetrics.impressions})`,
          engagement: sql<number>`max(${schema.contentMetrics.engagement})`,
          leads: sql<number>`max(${schema.contentMetrics.leads})`,
        })
        .from(schema.contentMetrics)
        .where(inArray(schema.contentMetrics.contentId, ids))
        .groupBy(schema.contentMetrics.contentId, schema.contentMetrics.platform)
    : [];

  const platformPerf = new Map<string, { views: number; reach: number; impressions: number; engagement: number; leads: number; posts: number }>();
  for (const m of metrics) {
    const p = platformPerf.get(m.platform) ?? { views: 0, reach: 0, impressions: 0, engagement: 0, leads: 0, posts: 0 };
    p.views += Number(m.views ?? 0);
    p.reach += Number(m.reach ?? 0);
    p.impressions += Number(m.impressions ?? 0);
    p.engagement += Number(m.engagement ?? 0);
    p.leads += Number(m.leads ?? 0);
    p.posts += 1;
    platformPerf.set(m.platform, p);
  }

  const topContent = [...metrics]
    .sort((a, b) => Number(b.engagement ?? 0) - Number(a.engagement ?? 0))
    .slice(0, 5)
    .map((m) => ({ ...m, item: rows.find((r) => r.id === m.contentId)! }));

  const channel = await db
    .select()
    .from(schema.channelMetrics)
    .where(and(lte(schema.channelMetrics.periodStart, filters.to), gte(schema.channelMetrics.periodEnd, filters.from)))
    .orderBy(desc(schema.channelMetrics.periodEnd));

  // History for sparklines: every period recorded for the platform/metric pairs shown this month.
  const channelHistory = channel.length
    ? await db
        .select({
          platform: schema.channelMetrics.platform,
          metric: schema.channelMetrics.metric,
          periodStart: schema.channelMetrics.periodStart,
          periodEnd: schema.channelMetrics.periodEnd,
          value: schema.channelMetrics.value,
        })
        .from(schema.channelMetrics)
        .where(inArray(schema.channelMetrics.platform, [...new Set(channel.map((c) => c.platform))]))
        .orderBy(asc(schema.channelMetrics.periodStart))
    : [];

  // Where the numbers come from and when they were last entered.
  const metricSources = ids.length
    ? await db
        .select({ source: schema.contentMetrics.source, at: sql<string>`max(${schema.contentMetrics.createdAt})` })
        .from(schema.contentMetrics)
        .where(inArray(schema.contentMetrics.contentId, ids))
        .groupBy(schema.contentMetrics.source)
    : [];
  const stampTimes = [...channel.map((c) => new Date(c.createdAt).getTime()), ...metricSources.map((m) => new Date(m.at).getTime())].filter((t) => !Number.isNaN(t));
  const stamp = {
    sources: [...channel.map((c) => c.source), ...metricSources.map((m) => m.source)],
    at: stampTimes.length ? new Date(Math.max(...stampTimes)) : null,
  };

  const period = filters.from.slice(0, 7);
  const kpis = await db.select().from(schema.kpiTargets).where(eq(schema.kpiTargets.period, period));

  return {
    today,
    counts: {
      total,
      published: published.length,
      inProduction: inProduction.length,
      pendingApproval: pendingApproval.length,
      overdue: overdueAll.length,
    },
    overdue: overdueAll.slice(0, 8),
    upcoming,
    mine,
    distribution,
    unassignedPillar,
    byStatus,
    campaigns,
    platformPerf: [...platformPerf.entries()].map(([platform, v]) => ({ platform, ...v })),
    topContent,
    channel,
    channelHistory,
    stamp,
    kpis,
    publishedCount: published.length,
    reelCount: published.filter((r) => r.format === "Reel").length,
  };
}
