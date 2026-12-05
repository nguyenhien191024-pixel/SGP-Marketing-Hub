"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requirePermission } from "@/lib/auth/dal";
import { logActivity } from "@/lib/activity";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { AngleSchema, ObjectiveSchema, PillarSchema } from "@/lib/validation";

const Uuid = z.string().uuid();
const done = () => revalidatePath("/", "layout");

export async function savePillar(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("strategy.manage");
    const data = PillarSchema.parse(input);
    const db = await getDb();
    const values = { ...data, platforms: data.platforms ?? [] };
    let rowId = id;
    if (id) {
      Uuid.parse(id);
      await db.update(schema.pillars).set({ ...values, updatedAt: new Date() }).where(eq(schema.pillars.id, id));
    } else {
      const [row] = await db.insert(schema.pillars).values(values).returning({ id: schema.pillars.id });
      rowId = row.id;
    }
    await logActivity(db, { actorId: user.id, action: id ? "pillar.update" : "pillar.create", entityType: "pillar", entityId: rowId, summary: `${id ? "Cập nhật" : "Thêm"} pillar ${data.code}. ${data.name}` });
    done();
    return ok({ id: rowId! }, "Đã lưu pillar");
  });
}

export async function saveAngle(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("strategy.manage");
    const data = AngleSchema.parse(input);
    const db = await getDb();
    let rowId = id;
    if (id) {
      Uuid.parse(id);
      await db.update(schema.angles).set({ ...data, updatedAt: new Date() }).where(eq(schema.angles.id, id));
    } else {
      const [row] = await db.insert(schema.angles).values(data).returning({ id: schema.angles.id });
      rowId = row.id;
    }
    await logActivity(db, { actorId: user.id, action: id ? "angle.update" : "angle.create", entityType: "angle", entityId: rowId, summary: `${id ? "Cập nhật" : "Thêm"} angle “${data.name}”` });
    done();
    return ok({ id: rowId! }, "Đã lưu angle");
  });
}

export async function deleteAngle(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("strategy.manage");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.angles).where(eq(schema.angles.id, id)).returning({ name: schema.angles.name });
    if (!row) return fail("Không tìm thấy angle.");
    await logActivity(db, { actorId: user.id, action: "angle.delete", entityType: "angle", entityId: id, summary: `Xoá angle “${row.name}” (nội dung liên quan giữ nguyên, bỏ liên kết)` });
    done();
    return ok(null, "Đã xoá angle");
  });
}

export async function saveObjective(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("strategy.manage");
    const data = ObjectiveSchema.parse(input);
    const db = await getDb();
    let rowId = id;
    if (id) {
      Uuid.parse(id);
      await db.update(schema.objectives).set({ ...data, updatedAt: new Date() }).where(eq(schema.objectives.id, id));
    } else {
      const [row] = await db.insert(schema.objectives).values(data).returning({ id: schema.objectives.id });
      rowId = row.id;
    }
    await logActivity(db, { actorId: user.id, action: id ? "objective.update" : "objective.create", entityType: "objective", entityId: rowId, summary: `${id ? "Cập nhật" : "Thêm"} mục tiêu “${data.title}”` });
    done();
    return ok({ id: rowId! }, "Đã lưu mục tiêu");
  });
}
