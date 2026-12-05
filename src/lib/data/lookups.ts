import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export type Lookups = Awaited<ReturnType<typeof getLookups>>;

/** Reference data used by filters and forms across modules. */
export async function getLookups() {
  const db = await getDb();
  const [users, pillars, angles, campaigns, platforms, markets, statuses, services] = await Promise.all([
    db
      .select({ id: schema.users.id, name: schema.users.name, role: schema.users.role, active: schema.users.active })
      .from(schema.users)
      .orderBy(asc(schema.users.name)),
    db
      .select({
        id: schema.pillars.id,
        code: schema.pillars.code,
        name: schema.pillars.name,
        color: schema.pillars.color,
        targetShare: schema.pillars.targetShare,
        funnelStage: schema.pillars.funnelStage,
        status: schema.pillars.status,
      })
      .from(schema.pillars)
      .orderBy(asc(schema.pillars.sortOrder), asc(schema.pillars.code)),
    db
      .select({
        id: schema.angles.id,
        pillarId: schema.angles.pillarId,
        code: schema.angles.code,
        name: schema.angles.name,
        cta: schema.angles.cta,
        touchpoint: schema.angles.touchpoint,
      })
      .from(schema.angles)
      .orderBy(asc(schema.angles.sortOrder)),
    db
      .select({ id: schema.campaigns.id, name: schema.campaigns.name, color: schema.campaigns.color, status: schema.campaigns.status })
      .from(schema.campaigns)
      .orderBy(asc(schema.campaigns.name)),
    db.select().from(schema.platforms).orderBy(asc(schema.platforms.sortOrder)),
    db.select().from(schema.markets).where(eq(schema.markets.active, true)).orderBy(asc(schema.markets.sortOrder)),
    db.select().from(schema.workflowStatuses).orderBy(asc(schema.workflowStatuses.sortOrder)),
    db.select({ id: schema.services.id, name: schema.services.name }).from(schema.services).orderBy(asc(schema.services.sortOrder)),
  ]);
  return { users, pillars, angles, campaigns, platforms, markets, statuses, services };
}

export async function getTheme() {
  try {
    const db = await getDb();
    const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "theme")).limit(1);
    return (row?.value ?? null) as { primary: string; sky: string; accent: string; verified?: boolean; note?: string } | null;
  } catch {
    return null;
  }
}
