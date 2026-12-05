"use server";

import { desc, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";
import { contentCode } from "@/lib/utils";

export type SearchHit = { type: "content" | "idea" | "brand" | "pillar"; id: string; title: string; subtitle?: string; href: string };

export async function globalSearch(query: string): Promise<SearchHit[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return [];
  const like = `%${q.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
  const db = await getDb();

  const codeMatch = /^sgp-?(\d+)$/i.exec(q);
  const [content, ideas, brand, pillars] = await Promise.all([
    db
      .select({ id: schema.contentItems.id, seq: schema.contentItems.seq, title: schema.contentItems.title, publishDate: schema.contentItems.publishDate })
      .from(schema.contentItems)
      .where(
        codeMatch
          ? or(ilike(schema.contentItems.title, like), ilike(schema.contentItems.hook, like))
          : or(ilike(schema.contentItems.title, like), ilike(schema.contentItems.hook, like), ilike(schema.contentItems.caption, like)),
      )
      .orderBy(desc(schema.contentItems.updatedAt))
      .limit(8),
    db
      .select({ id: schema.ideas.id, title: schema.ideas.title })
      .from(schema.ideas)
      .where(or(ilike(schema.ideas.title, like), ilike(schema.ideas.hook, like)))
      .limit(5),
    db
      .select({ id: schema.brandEntries.id, title: schema.brandEntries.title, section: schema.brandEntries.section })
      .from(schema.brandEntries)
      .where(or(ilike(schema.brandEntries.title, like), ilike(schema.brandEntries.body, like)))
      .limit(5),
    db
      .select({ id: schema.pillars.id, code: schema.pillars.code, name: schema.pillars.name })
      .from(schema.pillars)
      .where(or(ilike(schema.pillars.name, like), ilike(schema.pillars.code, like)))
      .limit(3),
  ]);

  let byCode: SearchHit[] = [];
  if (codeMatch) {
    const { eq } = await import("drizzle-orm");
    const rows = await db
      .select({ id: schema.contentItems.id, seq: schema.contentItems.seq, title: schema.contentItems.title })
      .from(schema.contentItems)
      .where(eq(schema.contentItems.seq, Number(codeMatch[1])))
      .limit(1);
    byCode = rows.map((r) => ({ type: "content", id: r.id, title: r.title, subtitle: contentCode(r.seq), href: `/studio/${r.id}` }));
  }

  return [
    ...byCode,
    ...content
      .filter((c) => !byCode.some((b) => b.id === c.id))
      .map((c) => ({ type: "content" as const, id: c.id, title: c.title, subtitle: `${contentCode(c.seq)}${c.publishDate ? " · " + c.publishDate : ""}`, href: `/studio/${c.id}` })),
    ...ideas.map((i) => ({ type: "idea" as const, id: i.id, title: i.title, subtitle: "Idea", href: `/ideas?focus=${i.id}` })),
    ...brand.map((b) => ({ type: "brand" as const, id: b.id, title: b.title, subtitle: "Brand Knowledge", href: `/brand?section=${b.section}#${b.id}` })),
    ...pillars.map((p) => ({ type: "pillar" as const, id: p.id, title: `${p.code}. ${p.name}`, subtitle: "Content Pillar", href: `/strategy#${p.id}` })),
  ];
}
