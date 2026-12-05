"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requirePermission } from "@/lib/auth/dal";
import { logActivity } from "@/lib/activity";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { IdeaSchema } from "@/lib/validation";
import { contentCode } from "@/lib/utils";

const Uuid = z.string().uuid();

export async function saveIdea(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("idea.manage");
    const data = IdeaSchema.parse(input);
    const db = await getDb();
    const values = { ...data, markets: data.markets ?? [], platforms: data.platforms ?? [] };
    if (id) {
      Uuid.parse(id);
      const [row] = await db.update(schema.ideas).set({ ...values, updatedAt: new Date() }).where(eq(schema.ideas.id, id)).returning({ id: schema.ideas.id });
      if (!row) return fail("Không tìm thấy ý tưởng.");
      await logActivity(db, { actorId: user.id, action: "idea.update", entityType: "idea", entityId: id, summary: `Cập nhật ý tưởng “${data.title}”` });
      revalidatePath("/ideas");
      return ok({ id }, "Đã lưu ý tưởng");
    }
    const [row] = await db.insert(schema.ideas).values({ ...values, createdById: user.id }).returning({ id: schema.ideas.id });
    await logActivity(db, { actorId: user.id, action: "idea.create", entityType: "idea", entityId: row.id, summary: `Thêm ý tưởng “${data.title}”` });
    revalidatePath("/ideas");
    return ok({ id: row.id }, "Đã thêm ý tưởng");
  });
}

export async function setIdeaStatus(id: string, status: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("idea.manage");
    Uuid.parse(id);
    const s = z.enum(["new", "shortlisted", "archived"]).parse(status);
    const db = await getDb();
    await db.update(schema.ideas).set({ status: s, updatedAt: new Date() }).where(eq(schema.ideas.id, id));
    await logActivity(db, { actorId: user.id, action: "idea.status", entityType: "idea", entityId: id, summary: `Đổi trạng thái ý tưởng → ${s}` });
    revalidatePath("/ideas");
    return ok(null, "Đã cập nhật");
  });
}

export async function deleteIdea(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("idea.manage");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.ideas).where(eq(schema.ideas.id, id)).returning({ title: schema.ideas.title });
    if (!row) return fail("Không tìm thấy ý tưởng.");
    await logActivity(db, { actorId: user.id, action: "idea.delete", entityType: "idea", entityId: id, summary: `Xoá ý tưởng “${row.title}”` });
    revalidatePath("/ideas");
    return ok(null, "Đã xoá");
  });
}

/** Converts an idea into a planned content item and links them. */
export async function convertIdea(id: string, publishDate?: string): Promise<ActionResult<{ contentId: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("content.create");
    Uuid.parse(id);
    const date = publishDate && /^\d{4}-\d{2}-\d{2}$/.test(publishDate) ? publishDate : null;
    const db = await getDb();
    const [idea] = await db.select().from(schema.ideas).where(eq(schema.ideas.id, id)).limit(1);
    if (!idea) return fail("Không tìm thấy ý tưởng.");
    if (idea.contentId) return fail("Ý tưởng này đã được chuyển thành nội dung.");
    const [item] = await db
      .insert(schema.contentItems)
      .values({
        title: idea.title,
        hook: idea.hook,
        insight: idea.insight,
        notes: [idea.concept, idea.notes].filter(Boolean).join("\n\n") || null,
        referenceLink: idea.referenceUrl,
        pillarId: idea.pillarId,
        angleId: idea.angleId,
        markets: idea.markets,
        platforms: idea.platforms.length ? idea.platforms : ["facebook"],
        priority: idea.priority,
        publishDate: date,
        status: "planned",
        createdById: user.id,
        assigneeId: user.id,
      })
      .returning({ id: schema.contentItems.id, seq: schema.contentItems.seq });
    await db.update(schema.ideas).set({ status: "converted", contentId: item.id, updatedAt: new Date() }).where(eq(schema.ideas.id, id));
    await logActivity(db, { actorId: user.id, action: "idea.convert", entityType: "content", entityId: item.id, summary: `Tạo ${contentCode(item.seq)} từ ý tưởng “${idea.title}”` });
    revalidatePath("/", "layout");
    return ok({ contentId: item.id }, `Đã tạo ${contentCode(item.seq)}`);
  });
}
