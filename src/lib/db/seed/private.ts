import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { DB } from "../index";
import * as schema from "../schema";

/**
 * Loads the workspace's business data from seed/private/workspace.json (gitignored) once.
 * The file is produced from SGP's own research/working files and must never be committed.
 */
export type PrivateSeed = {
  source: string;
  objectives?: { title: string; description?: string; kpi?: string; periodStart?: string; periodEnd?: string }[];
  insights?: { segment?: string; statement: string; painPoint?: string; barrier?: string; trigger?: string; evidence: "fact" | "hypothesis"; source?: string }[];
  pillars?: {
    code: string;
    name: string;
    objectiveIndex?: number;
    strategicObjective?: string;
    targetAudience?: string;
    customerInsight?: string;
    keyMessage?: string;
    touchpoint?: string;
    desiredAction?: string;
    funnelStage?: string;
    kpi?: string;
    targetShare: number;
    platforms?: string[];
    color?: string;
    angles?: {
      code?: string;
      name: string;
      touchpoint?: string;
      suggestedTopic?: string;
      preferredFormat?: string;
      market?: string;
      cta?: string;
      kpi?: string;
    }[];
  }[];
  campaigns?: {
    name: string;
    objective?: string;
    bigIdea?: string;
    keyMessage?: string;
    targetAudience?: string;
    markets?: string[];
    startDate?: string;
    endDate?: string;
    status?: string;
    budgetNote?: string;
    kpi?: string;
  }[];
  brandEntries?: {
    section: string;
    title: string;
    body: string;
    verification: "verified" | "pending" | "outdated";
    source?: string;
    tags?: string[];
  }[];
  priceEntries?: {
    service?: string;
    marketKey?: string;
    route: string;
    weightBand?: string;
    price: string;
    unit?: string;
    transitTime?: string;
    includes?: string;
    conditions?: string;
    source?: string;
  }[];
  contentItems?: {
    title: string;
    pillarCode?: string;
    angleName?: string;
    campaignName?: string;
    format?: string;
    contentType?: string;
    hook?: string;
    caption?: string;
    cta?: string;
    markets?: string[];
    platforms?: string[];
    publishDate?: string;
    publishTime?: string;
    status: string;
    approvalStatus?: string;
    publishedUrl?: string;
    feedback?: string;
    notes?: string;
    verificationNote?: string;
    funnelStage?: string;
    deadline?: string;
    referenceLink?: string;
  }[];
  ideas?: { title: string; hook?: string; concept?: string; pillarCode?: string; angleName?: string; markets?: string[]; priority?: string; tags?: string[]; notes?: string }[];
  channelMetrics?: { platform: string; periodStart: string; periodEnd: string; metric: string; value: number; source: string; note?: string }[];
  kpiTargets?: { platform: string; period: string; metric: string; target: number; status: "proposed" | "approved"; note?: string }[];
  settings?: { key: string; value: unknown }[];
};

export async function loadPrivateSeed(db: DB, file?: string) {
  const target = file ?? path.join(/* turbopackIgnore: true */ process.cwd(), "seed", "private", "workspace.json");
  if (process.env.SKIP_PRIVATE_SEED === "true" || !fs.existsSync(target)) return { loaded: false as const };

  const [flag] = await db
    .select()
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "private_seed_loaded"))
    .limit(1);
  if (flag) return { loaded: false as const };

  const data = JSON.parse(fs.readFileSync(target, "utf8")) as PrivateSeed;
  await importWorkspace(db, data);
  await db.insert(schema.appSettings).values({
    key: "private_seed_loaded",
    value: { at: new Date().toISOString(), source: data.source },
  });
  console.info(`[seed] Loaded private workspace data (${data.source}).`);
  return { loaded: true as const };
}

export async function importWorkspace(db: DB, data: PrivateSeed) {
  const objectiveIds: string[] = [];
  for (const [i, o] of (data.objectives ?? []).entries()) {
    const [row] = await db
      .insert(schema.objectives)
      .values({ ...o, sortOrder: i })
      .returning({ id: schema.objectives.id });
    objectiveIds.push(row.id);
  }

  for (const ins of data.insights ?? []) await db.insert(schema.insights).values(ins);

  const pillarIds = new Map<string, string>();
  const angleIds = new Map<string, string>();
  for (const [i, p] of (data.pillars ?? []).entries()) {
    const { angles, objectiveIndex, ...rest } = p;
    const [row] = await db
      .insert(schema.pillars)
      .values({
        ...rest,
        platforms: rest.platforms ?? [],
        objectiveId: objectiveIndex !== undefined ? objectiveIds[objectiveIndex] ?? null : null,
        sortOrder: i,
      })
      .returning({ id: schema.pillars.id });
    pillarIds.set(p.code, row.id);
    for (const [j, a] of (angles ?? []).entries()) {
      const [ar] = await db
        .insert(schema.angles)
        .values({ ...a, pillarId: row.id, sortOrder: j })
        .returning({ id: schema.angles.id });
      angleIds.set(`${p.code}::${a.name}`, ar.id);
    }
  }

  const campaignIds = new Map<string, string>();
  for (const c of data.campaigns ?? []) {
    const [row] = await db
      .insert(schema.campaigns)
      .values({ ...c, markets: c.markets ?? [] })
      .returning({ id: schema.campaigns.id });
    campaignIds.set(c.name, row.id);
  }

  for (const [i, b] of (data.brandEntries ?? []).entries()) {
    const [row] = await db
      .insert(schema.brandEntries)
      .values({ ...b, tags: b.tags ?? [], sortOrder: i })
      .returning();
    await db.insert(schema.brandEntryVersions).values({
      entryId: row.id,
      version: 1,
      title: row.title,
      body: row.body,
      verification: row.verification,
      source: row.source,
    });
  }

  const serviceRows = await db.select().from(schema.services);
  for (const p of data.priceEntries ?? []) {
    const service = serviceRows.find((s) => s.name === p.service);
    const { service: _omit, ...rest } = p;
    void _omit;
    await db.insert(schema.priceEntries).values({ ...rest, serviceId: service?.id ?? null, verification: "pending" });
  }

  for (const c of data.contentItems ?? []) {
    const { pillarCode, angleName, campaignName, ...rest } = c;
    await db.insert(schema.contentItems).values({
      ...rest,
      markets: rest.markets ?? [],
      platforms: rest.platforms ?? ["facebook"],
      pillarId: pillarCode ? pillarIds.get(pillarCode) ?? null : null,
      angleId: pillarCode && angleName ? angleIds.get(`${pillarCode}::${angleName}`) ?? null : null,
      campaignId: campaignName ? campaignIds.get(campaignName) ?? null : null,
    });
  }

  for (const idea of data.ideas ?? []) {
    const { pillarCode, angleName, ...rest } = idea;
    await db.insert(schema.ideas).values({
      ...rest,
      markets: rest.markets ?? [],
      tags: rest.tags ?? [],
      pillarId: pillarCode ? pillarIds.get(pillarCode) ?? null : null,
      angleId: pillarCode && angleName ? angleIds.get(`${pillarCode}::${angleName}`) ?? null : null,
    });
  }

  if (data.channelMetrics?.length) await db.insert(schema.channelMetrics).values(data.channelMetrics);
  if (data.kpiTargets?.length) await db.insert(schema.kpiTargets).values(data.kpiTargets);
  for (const st of data.settings ?? []) {
    await db
      .insert(schema.appSettings)
      .values({ key: st.key, value: st.value as object })
      .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: st.value as object, updatedAt: new Date() } });
  }
}
