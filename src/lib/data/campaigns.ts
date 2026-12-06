import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { listContent } from "./content";
import { snapshotsFor } from "./analytics";
import { PUBLISHED_STATUSES } from "@/lib/workflow";
import { addSnapshot, emptyTotals, engagementRate } from "@/lib/metrics";

/** Campaign list with content counts. */
export async function listCampaigns() {
  const db = await getDb();
  const [campaigns, items] = await Promise.all([
    db.select().from(schema.campaigns).orderBy(desc(schema.campaigns.startDate), asc(schema.campaigns.name)),
    db
      .select({ campaignId: schema.contentItems.campaignId, status: schema.contentItems.status })
      .from(schema.contentItems)
      .where(eq(schema.contentItems.archived, false)),
  ]);
  return campaigns.map((c) => {
    const mine = items.filter((i) => i.campaignId === c.id);
    return { ...c, total: mine.length, published: mine.filter((i) => PUBLISHED_STATUSES.includes(i.status)).length };
  });
}

/** One campaign with its content plan and recorded performance. */
export async function getCampaign(id: string) {
  const db = await getDb();
  const [campaign] = await db.select().from(schema.campaigns).where(eq(schema.campaigns.id, id)).limit(1);
  if (!campaign) return null;
  const rows = await listContent({ campaign: id });
  const published = rows.filter((r) => PUBLISHED_STATUSES.includes(r.status));
  const snapshots = await snapshotsFor(published.map((r) => r.id));
  const totals = emptyTotals();
  for (const s of snapshots) addSnapshot(totals, s);
  totals.posts = new Set(snapshots.map((s) => s.contentId)).size;
  const perItem = new Map<string, ReturnType<typeof emptyTotals>>();
  for (const s of snapshots) perItem.set(s.contentId, addSnapshot(perItem.get(s.contentId) ?? emptyTotals(), s));
  const latestAt = snapshots.map((s) => String(s.createdAt)).sort().at(-1) ?? null;
  return {
    campaign,
    rows,
    published: published.length,
    totals,
    rate: engagementRate(totals),
    perItem: Object.fromEntries([...perItem.entries()].map(([k, t]) => [k, { ...t, rate: engagementRate(t) }])),
    stamp: { sources: snapshots.map((s) => s.source), at: latestAt },
  };
}
