import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { todayVN } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** Full workspace backup as JSON. Admin only. Password hashes are never exported. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "settings.manage")) {
    return new Response("Forbidden", { status: 403 });
  }
  const db = await getDb();
  const tables = {
    users: db.select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, role: schema.users.role, active: schema.users.active, createdAt: schema.users.createdAt }).from(schema.users),
    appSettings: db.select().from(schema.appSettings),
    platforms: db.select().from(schema.platforms),
    markets: db.select().from(schema.markets),
    services: db.select().from(schema.services),
    workflowStatuses: db.select().from(schema.workflowStatuses),
    brandEntries: db.select().from(schema.brandEntries),
    brandEntryVersions: db.select().from(schema.brandEntryVersions),
    priceEntries: db.select().from(schema.priceEntries),
    objectives: db.select().from(schema.objectives),
    pillars: db.select().from(schema.pillars),
    angles: db.select().from(schema.angles),
    insights: db.select().from(schema.insights),
    campaigns: db.select().from(schema.campaigns),
    ideas: db.select().from(schema.ideas),
    contentItems: db.select().from(schema.contentItems),
    contentVersions: db.select().from(schema.contentVersions),
    contentRevisions: db.select().from(schema.contentRevisions),
    checklistItems: db.select().from(schema.checklistItems),
    comments: db.select().from(schema.comments),
    attachments: db.select().from(schema.attachments),
    approvalRequests: db.select().from(schema.approvalRequests),
    contentMetrics: db.select().from(schema.contentMetrics),
    channelMetrics: db.select().from(schema.channelMetrics),
    kpiTargets: db.select().from(schema.kpiTargets),
    activityLog: db.select().from(schema.activityLog),
    savedViews: db.select().from(schema.savedViews),
  };
  const data: Record<string, unknown> = {};
  for (const [k, q] of Object.entries(tables)) data[k] = await q;
  await logActivity(db, { actorId: user.id, action: "data.backup", entityType: "workspace", summary: "Tải backup JSON toàn bộ workspace" });
  const body = JSON.stringify({ app: "sgp-marketing-hub", exportedAt: new Date().toISOString(), exportedBy: user.email, data }, null, 2);
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="sgp-hub-backup-${todayVN()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
