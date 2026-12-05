"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requirePermission } from "@/lib/auth/dal";
import { can } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { BrandEntrySchema, PriceEntrySchema } from "@/lib/validation";
import { BRAND_SECTIONS } from "@/lib/constants";

const Uuid = z.string().uuid();
const done = () => revalidatePath("/", "layout");

/** Every save creates a new version row; only brand.verify can mark something "verified". */
export async function saveBrandEntry(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("brand.edit");
    const data = BrandEntrySchema.parse(input);
    if (!BRAND_SECTIONS.some((s) => s.key === data.section)) return fail("Mục không hợp lệ.");
    const db = await getDb();
    const canVerify = can(user.role, "brand.verify");

    if (id) {
      Uuid.parse(id);
      const [prev] = await db.select().from(schema.brandEntries).where(eq(schema.brandEntries.id, id)).limit(1);
      if (!prev) return fail("Không tìm thấy mục.");
      const contentChanged = prev.title !== data.title || prev.body !== data.body;
      let verification = data.verification;
      if (verification === "verified" && !canVerify) {
        verification = prev.verification === "verified" && !contentChanged ? "verified" : "pending";
      }
      // Editing verified content without verify rights drops it back to pending.
      if (contentChanged && prev.verification === "verified" && !canVerify) verification = "pending";
      const version = prev.version + 1;
      const verifiedNow = verification === "verified" && (prev.verification !== "verified" || contentChanged);
      await db
        .update(schema.brandEntries)
        .set({
          ...data,
          verification,
          version,
          updatedById: user.id,
          updatedAt: new Date(),
          ...(verifiedNow ? { verifiedBy: user.name, verifiedAt: new Date() } : {}),
        })
        .where(eq(schema.brandEntries.id, id));
      await db.insert(schema.brandEntryVersions).values({ entryId: id, version, title: data.title, body: data.body, verification, source: data.source, changedById: user.id });
      await logActivity(db, { actorId: user.id, action: "brand.update", entityType: "brand_entry", entityId: id, summary: `Cập nhật “${data.title}” → v${version} (${verification})` });
      done();
      return ok({ id }, verification !== data.verification ? "Đã lưu — trạng thái chuyển về Chờ xác nhận (cần người có quyền xác minh)" : `Đã lưu v${version}`);
    }

    const verification = data.verification === "verified" && !canVerify ? "pending" : data.verification;
    const [row] = await db
      .insert(schema.brandEntries)
      .values({ ...data, verification, updatedById: user.id, ...(verification === "verified" ? { verifiedBy: user.name, verifiedAt: new Date() } : {}) })
      .returning();
    await db.insert(schema.brandEntryVersions).values({ entryId: row.id, version: 1, title: row.title, body: row.body, verification, source: row.source, changedById: user.id });
    await logActivity(db, { actorId: user.id, action: "brand.create", entityType: "brand_entry", entityId: row.id, summary: `Thêm “${data.title}”` });
    done();
    return ok({ id: row.id }, "Đã thêm");
  });
}

export async function restoreBrandVersion(entryId: string, version: number): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("brand.edit");
    Uuid.parse(entryId);
    const db = await getDb();
    const [v] = await db
      .select()
      .from(schema.brandEntryVersions)
      .where(and(eq(schema.brandEntryVersions.entryId, entryId), eq(schema.brandEntryVersions.version, z.number().int().parse(version))))
      .limit(1);
    const [cur] = await db.select().from(schema.brandEntries).where(eq(schema.brandEntries.id, entryId)).limit(1);
    if (!v || !cur) return fail("Không tìm thấy phiên bản.");
    const next = cur.version + 1;
    // Restored text must be re-verified unless the restorer can verify.
    const verification = can(user.role, "brand.verify") ? v.verification : "pending";
    await db.update(schema.brandEntries).set({ title: v.title, body: v.body, source: v.source, verification, version: next, updatedById: user.id, updatedAt: new Date() }).where(eq(schema.brandEntries.id, entryId));
    await db.insert(schema.brandEntryVersions).values({ entryId, version: next, title: v.title, body: v.body, verification, source: v.source, changedById: user.id });
    await logActivity(db, { actorId: user.id, action: "brand.restore", entityType: "brand_entry", entityId: entryId, summary: `Khôi phục “${v.title}” từ v${v.version} → v${next}` });
    done();
    return ok(null, `Đã khôi phục v${v.version}`);
  });
}

export async function getBrandHistory(entryId: string) {
  await requirePermission("content.view");
  Uuid.parse(entryId);
  const db = await getDb();
  const rows = await db.select().from(schema.brandEntryVersions).where(eq(schema.brandEntryVersions.entryId, entryId)).orderBy(desc(schema.brandEntryVersions.version));
  const users = await db.select({ id: schema.users.id, name: schema.users.name }).from(schema.users);
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), changedBy: users.find((u) => u.id === r.changedById)?.name ?? "Hệ thống" }));
}

export async function deleteBrandEntry(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("brand.verify");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.brandEntries).where(eq(schema.brandEntries.id, id)).returning({ title: schema.brandEntries.title });
    if (!row) return fail("Không tìm thấy mục.");
    await logActivity(db, { actorId: user.id, action: "brand.delete", entityType: "brand_entry", entityId: id, summary: `Xoá “${row.title}”` });
    done();
    return ok(null, "Đã xoá");
  });
}

export async function savePriceEntry(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("brand.edit");
    const data = PriceEntrySchema.parse(input);
    const canVerify = can(user.role, "brand.verify");
    const db = await getDb();
    let verification = data.verification;
    if (verification === "verified" && !canVerify) verification = "pending";
    let rowId = id;
    if (id) {
      Uuid.parse(id);
      await db.update(schema.priceEntries).set({ ...data, verification, updatedAt: new Date() }).where(eq(schema.priceEntries.id, id));
    } else {
      const [row] = await db.insert(schema.priceEntries).values({ ...data, verification }).returning({ id: schema.priceEntries.id });
      rowId = row.id;
    }
    await logActivity(db, { actorId: user.id, action: id ? "price.update" : "price.create", entityType: "price_entry", entityId: rowId, summary: `${id ? "Cập nhật" : "Thêm"} giá ${data.route} ${data.weightBand ?? ""}: ${data.price} ${data.unit} (${verification})` });
    done();
    return ok({ id: rowId! }, verification !== data.verification ? "Đã lưu — giá ở trạng thái Chờ xác nhận" : "Đã lưu giá");
  });
}

export async function deletePriceEntry(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("brand.verify");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.priceEntries).where(eq(schema.priceEntries.id, id)).returning({ route: schema.priceEntries.route });
    if (!row) return fail("Không tìm thấy.");
    await logActivity(db, { actorId: user.id, action: "price.delete", entityType: "price_entry", entityId: id, summary: `Xoá giá ${row.route}` });
    done();
    return ok(null, "Đã xoá");
  });
}
