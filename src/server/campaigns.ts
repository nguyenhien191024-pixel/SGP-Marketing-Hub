"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requirePermission } from "@/lib/auth/dal";
import { logActivity } from "@/lib/activity";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { CampaignSchema } from "@/lib/validation";

const Uuid = z.string().uuid();

export async function saveCampaign(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("strategy.manage");
    const data = CampaignSchema.parse(input);
    const db = await getDb();
    const values = { ...data, markets: data.markets ?? [] };
    let rowId = id;
    if (id) {
      Uuid.parse(id);
      const [row] = await db
        .update(schema.campaigns)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(schema.campaigns.id, id))
        .returning({ id: schema.campaigns.id });
      if (!row) return fail("Không tìm thấy campaign.");
    } else {
      const [row] = await db.insert(schema.campaigns).values(values).returning({ id: schema.campaigns.id });
      rowId = row.id;
    }
    await logActivity(db, {
      actorId: user.id,
      action: id ? "campaign.update" : "campaign.create",
      entityType: "campaign",
      entityId: rowId,
      summary: `${id ? "Cập nhật" : "Tạo"} campaign “${data.name}”`,
    });
    revalidatePath("/", "layout");
    return ok({ id: rowId! }, "Đã lưu campaign");
  });
}

export async function deleteCampaign(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("strategy.manage");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.campaigns).where(eq(schema.campaigns.id, id)).returning({ name: schema.campaigns.name });
    if (!row) return fail("Không tìm thấy campaign.");
    await logActivity(db, {
      actorId: user.id,
      action: "campaign.delete",
      entityType: "campaign",
      entityId: id,
      summary: `Xoá campaign “${row.name}” (nội dung liên quan giữ nguyên, bỏ liên kết)`,
    });
    revalidatePath("/", "layout");
    return ok(null, "Đã xoá campaign");
  });
}
