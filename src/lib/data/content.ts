import "server-only";
import { and, arrayOverlaps, asc, desc, eq, gte, ilike, isNull, lte, or, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export type ContentFilters = {
  from?: string;
  to?: string;
  platform?: string;
  market?: string;
  pillar?: string;
  campaign?: string;
  status?: string;
  assignee?: string;
  q?: string;
  includeUnscheduled?: boolean;
};

export function readFilters(sp: Record<string, string | string[] | undefined>): ContentFilters {
  const pick = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : undefined);
  return {
    platform: pick("platform"),
    market: pick("market"),
    pillar: pick("pillar"),
    campaign: pick("campaign"),
    status: pick("status"),
    assignee: pick("assignee"),
    q: pick("q")?.slice(0, 100),
  };
}

function whereFor(f: ContentFilters): SQL | undefined {
  const c = schema.contentItems;
  const parts: (SQL | undefined)[] = [eq(c.archived, false)];
  if (f.from && f.to) {
    const inRange = and(gte(c.publishDate, f.from), lte(c.publishDate, f.to));
    parts.push(f.includeUnscheduled ? or(inRange, isNull(c.publishDate)) : inRange);
  }
  if (f.platform) parts.push(arrayOverlaps(c.platforms, [f.platform]));
  if (f.market) parts.push(arrayOverlaps(c.markets, [f.market]));
  if (f.pillar) parts.push(eq(c.pillarId, f.pillar));
  if (f.campaign) parts.push(eq(c.campaignId, f.campaign));
  if (f.status) parts.push(eq(c.status, f.status));
  if (f.assignee) parts.push(or(eq(c.assigneeId, f.assignee), eq(c.designerId, f.assignee), eq(c.editorId, f.assignee)));
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
    parts.push(or(ilike(c.title, like), ilike(c.hook, like), ilike(c.topic, like), ilike(c.caption, like)));
  }
  return and(...parts);
}

/** Lightweight rows for calendar, table, kanban and dashboard. */
export async function listContent(f: ContentFilters = {}) {
  const db = await getDb();
  const c = schema.contentItems;
  return db
    .select({
      id: c.id,
      seq: c.seq,
      title: c.title,
      status: c.status,
      approvalStatus: c.approvalStatus,
      priority: c.priority,
      format: c.format,
      platforms: c.platforms,
      markets: c.markets,
      pillarId: c.pillarId,
      angleId: c.angleId,
      campaignId: c.campaignId,
      assigneeId: c.assigneeId,
      designerId: c.designerId,
      editorId: c.editorId,
      startDate: c.startDate,
      deadline: c.deadline,
      publishDate: c.publishDate,
      publishTime: c.publishTime,
      hook: c.hook,
      funnelStage: c.funnelStage,
      publishedUrl: c.publishedUrl,
      verificationNote: c.verificationNote,
      sortOrder: c.sortOrder,
      updatedAt: c.updatedAt,
    })
    .from(c)
    .where(whereFor(f))
    .orderBy(asc(c.publishDate), asc(c.publishTime), asc(c.sortOrder), desc(c.updatedAt))
    .limit(2000);
}
export type ContentRow = Awaited<ReturnType<typeof listContent>>[number];

export async function getContent(id: string) {
  const db = await getDb();
  const [item] = await db.select().from(schema.contentItems).where(eq(schema.contentItems.id, id)).limit(1);
  if (!item) return null;
  const [versions, revisions, checklist, comments, attachments, approvals, metrics, activity] = await Promise.all([
    db.select().from(schema.contentVersions).where(eq(schema.contentVersions.contentId, id)).orderBy(asc(schema.contentVersions.createdAt)),
    db
      .select({
        id: schema.contentRevisions.id,
        revision: schema.contentRevisions.revision,
        note: schema.contentRevisions.note,
        createdAt: schema.contentRevisions.createdAt,
        createdById: schema.contentRevisions.createdById,
        snapshot: schema.contentRevisions.snapshot,
      })
      .from(schema.contentRevisions)
      .where(eq(schema.contentRevisions.contentId, id))
      .orderBy(desc(schema.contentRevisions.revision)),
    db.select().from(schema.checklistItems).where(eq(schema.checklistItems.contentId, id)).orderBy(asc(schema.checklistItems.sortOrder), asc(schema.checklistItems.createdAt)),
    db.select().from(schema.comments).where(eq(schema.comments.contentId, id)).orderBy(asc(schema.comments.createdAt)),
    db.select().from(schema.attachments).where(eq(schema.attachments.contentId, id)).orderBy(desc(schema.attachments.createdAt)),
    db.select().from(schema.approvalRequests).where(eq(schema.approvalRequests.contentId, id)).orderBy(desc(schema.approvalRequests.createdAt)),
    db.select().from(schema.contentMetrics).where(eq(schema.contentMetrics.contentId, id)).orderBy(desc(schema.contentMetrics.capturedAt)),
    db
      .select()
      .from(schema.activityLog)
      .where(and(eq(schema.activityLog.entityType, "content"), eq(schema.activityLog.entityId, id)))
      .orderBy(desc(schema.activityLog.createdAt))
      .limit(100),
  ]);
  return { item, versions, revisions, checklist, comments, attachments, approvals, metrics, activity };
}
export type ContentDetail = NonNullable<Awaited<ReturnType<typeof getContent>>>;

/** Snapshot of the fields that matter for review & version comparison. */
export function snapshotOf(item: typeof schema.contentItems.$inferSelect) {
  return {
    title: item.title,
    hook: item.hook,
    caption: item.caption,
    cta: item.cta,
    hashtags: item.hashtags,
    script: item.script,
    designBrief: item.designBrief,
    motionBrief: item.motionBrief,
    format: item.format,
    platforms: item.platforms,
    publishDate: item.publishDate,
    publishTime: item.publishTime,
  };
}
