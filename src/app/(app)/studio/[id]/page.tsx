import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { getContent } from "@/lib/data/content";
import { getLookups } from "@/lib/data/lookups";
import { getDb, schema } from "@/lib/db";
import { permissionsFor } from "@/lib/rbac";
import { StudioEditor } from "./studio-editor";

export default async function StudioPage({ params, searchParams }: PageProps<"/studio/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { tab } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [detail, lookups] = await Promise.all([getContent(id), getLookups()]);
  if (!detail) notFound();

  const db = await getDb();
  const [forbidden, guidelines] = await Promise.all([
    db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "forbidden_terms")).limit(1),
    db
      .select({ id: schema.brandEntries.id, title: schema.brandEntries.title, body: schema.brandEntries.body, section: schema.brandEntries.section, verification: schema.brandEntries.verification })
      .from(schema.brandEntries)
      .where(and(inArray(schema.brandEntries.section, ["personality", "guidelines", "cta", "key_message"]))),
  ]);
  const terms = ((forbidden[0]?.value as { terms?: string[] } | undefined)?.terms ?? []).filter(Boolean);
  const pillar = lookups.pillars.find((p) => p.id === detail.item.pillarId);
  const angle = lookups.angles.find((a) => a.id === detail.item.angleId);

  return (
    <StudioEditor
      key={detail.item.id}
      detail={JSON.parse(JSON.stringify(detail))}
      lookups={lookups}
      permissions={permissionsFor(user.role)}
      currentUserId={user.id}
      forbiddenTerms={terms}
      guidelines={guidelines}
      pillarContext={pillar ? { ...pillar, angle: angle ?? null } : null}
      initialTab={typeof tab === "string" ? tab : "copy"}
    />
  );
}
