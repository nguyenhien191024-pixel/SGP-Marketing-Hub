"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";

/** Pages that support saved views. Only their own query params are stored. */
const PAGES = ["/calendar", "/production", "/ideas"] as const;
/** Anchors like date/month are dropped so a view stays relative to "now". */
const DROP = new Set(["date", "month", "focus"]);

export async function saveView(input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requireUser();
    const data = z
      .object({ page: z.enum(PAGES), name: z.string().trim().min(1, "Đặt tên bộ lọc").max(40), query: z.string().max(1000) })
      .parse(input);
    const params = new URLSearchParams(data.query);
    for (const k of [...params.keys()]) if (DROP.has(k)) params.delete(k);
    const query = params.toString();
    if (!query) return fail("Chưa có bộ lọc nào để lưu.");
    const db = await getDb();
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.savedViews)
      .where(and(eq(schema.savedViews.userId, user.id), eq(schema.savedViews.page, data.page)));
    if (n >= 12) return fail("Tối đa 12 bộ lọc mỗi trang. Xoá bớt bộ lọc cũ.");
    const [row] = await db.insert(schema.savedViews).values({ userId: user.id, page: data.page, name: data.name, query }).returning({ id: schema.savedViews.id });
    revalidatePath(data.page);
    return ok({ id: row.id }, `Đã lưu bộ lọc “${data.name}”`);
  });
}

export async function deleteView(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requireUser();
    z.string().uuid().parse(id);
    const db = await getDb();
    // Users can only delete their own views.
    const [row] = await db
      .delete(schema.savedViews)
      .where(and(eq(schema.savedViews.id, id), eq(schema.savedViews.userId, user.id)))
      .returning({ page: schema.savedViews.page });
    if (!row) return fail("Không tìm thấy bộ lọc.");
    revalidatePath(row.page);
    return ok(null, "Đã xoá bộ lọc");
  });
}
