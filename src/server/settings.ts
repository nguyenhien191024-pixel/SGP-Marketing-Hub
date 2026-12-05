"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requirePermission } from "@/lib/auth/dal";
import { hashPassword } from "@/lib/auth/password";
import { isRole } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { UserCreateSchema } from "@/lib/validation";

const Uuid = z.string().uuid();
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Mã màu dạng #RRGGBB");
const done = () => revalidatePath("/", "layout");

/* ---------------- Team ---------------- */

export async function createUser(input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const admin = await requirePermission("team.manage");
    const data = UserCreateSchema.parse(input);
    if (!isRole(data.role)) return fail("Vai trò không hợp lệ.", { role: "Vai trò không hợp lệ" });
    const db = await getDb();
    const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(sql`lower(${schema.users.email}) = ${data.email}`).limit(1);
    if (exists) return fail("Email đã tồn tại.", { email: "Email đã tồn tại" });
    const [row] = await db
      .insert(schema.users)
      .values({ email: data.email, name: data.name, role: data.role, passwordHash: await hashPassword(data.password) })
      .returning({ id: schema.users.id });
    await logActivity(db, { actorId: admin.id, action: "user.create", entityType: "user", entityId: row.id, summary: `Tạo tài khoản ${data.email} (${data.role})` });
    done();
    return ok({ id: row.id }, "Đã tạo tài khoản. Gửi mật khẩu cho thành viên qua kênh nội bộ an toàn.");
  });
}

export async function updateUser(id: string, input: unknown): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const admin = await requirePermission("team.manage");
    Uuid.parse(id);
    const data = z
      .object({ name: z.string().trim().min(2).max(120), role: z.string(), active: z.boolean(), password: z.string().max(200).optional() })
      .parse(input);
    if (!isRole(data.role)) return fail("Vai trò không hợp lệ.");
    const db = await getDb();
    if (id === admin.id && (data.role !== "admin" || !data.active)) return fail("Không thể tự hạ quyền hoặc tự khoá tài khoản của chính mình.");
    if (data.role !== "admin" || !data.active) {
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.users)
        .where(and(eq(schema.users.role, "admin"), eq(schema.users.active, true), ne(schema.users.id, id)));
      if (n === 0) return fail("Phải còn ít nhất một Admin đang hoạt động.");
    }
    if (data.password && data.password.length > 0 && data.password.length < 10) return fail("Mật khẩu tối thiểu 10 ký tự.", { password: "Tối thiểu 10 ký tự" });
    await db
      .update(schema.users)
      .set({
        name: data.name,
        role: data.role,
        active: data.active,
        updatedAt: new Date(),
        ...(data.password ? { passwordHash: await hashPassword(data.password) } : {}),
      })
      .where(eq(schema.users.id, id));
    await logActivity(db, { actorId: admin.id, action: "user.update", entityType: "user", entityId: id, summary: `Cập nhật tài khoản ${data.name}: ${data.role}${data.active ? "" : " (đã khoá)"}${data.password ? ", đặt lại mật khẩu" : ""}` });
    done();
    return ok(null, "Đã cập nhật thành viên");
  });
}

/* ---------------- Workflow statuses ---------------- */

const StatusSchema = z.object({
  key: z.string().trim().regex(/^[a-z][a-z0-9_]{1,30}$/, "Chỉ chữ thường, số, gạch dưới (vd: video_shooting)"),
  label: z.string().trim().min(2).max(60),
  color: Hex,
  sortOrder: z.coerce.number().int().min(0).max(999),
  isDone: z.boolean().optional(),
});

export async function saveStatus(existingKey: string | null, input: unknown): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("settings.manage");
    const data = StatusSchema.parse(input);
    const db = await getDb();
    if (existingKey) {
      const [cur] = await db.select().from(schema.workflowStatuses).where(eq(schema.workflowStatuses.key, existingKey)).limit(1);
      if (!cur) return fail("Không tìm thấy trạng thái.");
      // System statuses keep their key and rules; only label/colour/order change.
      await db
        .update(schema.workflowStatuses)
        .set({ label: data.label, color: data.color, sortOrder: data.sortOrder, ...(cur.isSystem ? {} : { isDone: Boolean(data.isDone) }) })
        .where(eq(schema.workflowStatuses.key, existingKey));
    } else {
      const [exists] = await db.select().from(schema.workflowStatuses).where(eq(schema.workflowStatuses.key, data.key)).limit(1);
      if (exists) return fail("Key đã tồn tại.", { key: "Key đã tồn tại" });
      // Custom statuses can never bypass approval: they are always pre-approval steps.
      await db.insert(schema.workflowStatuses).values({ key: data.key, label: data.label, color: data.color, sortOrder: data.sortOrder, isSystem: false, requiresApproval: false, isDone: Boolean(data.isDone) });
    }
    await logActivity(db, { actorId: user.id, action: existingKey ? "status.update" : "status.create", entityType: "workflow_status", entityId: existingKey ?? data.key, summary: `${existingKey ? "Cập nhật" : "Thêm"} trạng thái “${data.label}”` });
    done();
    return ok(null, "Đã lưu trạng thái");
  });
}

export async function deleteStatus(key: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("settings.manage");
    const db = await getDb();
    const [cur] = await db.select().from(schema.workflowStatuses).where(eq(schema.workflowStatuses.key, key)).limit(1);
    if (!cur) return fail("Không tìm thấy trạng thái.");
    if (cur.isSystem) return fail("Không thể xoá trạng thái hệ thống.");
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.contentItems).where(eq(schema.contentItems.status, key));
    if (n > 0) return fail(`Còn ${n} nội dung ở trạng thái này. Chuyển chúng sang trạng thái khác trước.`);
    await db.delete(schema.workflowStatuses).where(eq(schema.workflowStatuses.key, key));
    await logActivity(db, { actorId: user.id, action: "status.delete", entityType: "workflow_status", entityId: key, summary: `Xoá trạng thái “${cur.label}”` });
    done();
    return ok(null, "Đã xoá");
  });
}

/* ---------------- Platforms & markets ---------------- */

export async function savePlatform(key: string | null, input: unknown): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("settings.manage");
    const data = z
      .object({
        key: z.string().trim().regex(/^[a-z][a-z0-9_]{1,30}$/, "Chỉ chữ thường, số, gạch dưới"),
        name: z.string().trim().min(2).max(60),
        color: Hex,
        active: z.boolean(),
        accountName: z.string().trim().max(120).optional(),
        accountUrl: z.string().trim().max(500).refine((s) => s === "" || /^https?:\/\//.test(s), "Link phải bắt đầu bằng http(s)://").optional(),
      })
      .parse(input);
    const db = await getDb();
    const values = { name: data.name, color: data.color, active: data.active, accountName: data.accountName || null, accountUrl: data.accountUrl || null };
    if (key) await db.update(schema.platforms).set(values).where(eq(schema.platforms.key, key));
    else {
      const [exists] = await db.select().from(schema.platforms).where(eq(schema.platforms.key, data.key)).limit(1);
      if (exists) return fail("Key đã tồn tại.", { key: "Key đã tồn tại" });
      await db.insert(schema.platforms).values({ key: data.key, ...values, sortOrder: 50 });
    }
    await logActivity(db, { actorId: user.id, action: "platform.save", entityType: "platform", entityId: key ?? data.key, summary: `Lưu nền tảng ${data.name}${data.active ? "" : " (tắt)"}` });
    done();
    return ok(null, "Đã lưu nền tảng");
  });
}

export async function saveMarket(key: string | null, input: unknown): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("settings.manage");
    const data = z
      .object({ key: z.string().trim().regex(/^[a-z]{2,10}$/, "2–10 chữ thường, vd: us, au, eu"), name: z.string().trim().min(2).max(60), region: z.string().trim().max(60).optional(), active: z.boolean() })
      .parse(input);
    const db = await getDb();
    if (key) await db.update(schema.markets).set({ name: data.name, region: data.region || null, active: data.active }).where(eq(schema.markets.key, key));
    else {
      const [exists] = await db.select().from(schema.markets).where(eq(schema.markets.key, data.key)).limit(1);
      if (exists) return fail("Key đã tồn tại.", { key: "Key đã tồn tại" });
      await db.insert(schema.markets).values({ key: data.key, name: data.name, region: data.region || null, active: data.active, sortOrder: 50 });
    }
    await logActivity(db, { actorId: user.id, action: "market.save", entityType: "market", entityId: key ?? data.key, summary: `Lưu thị trường ${data.name}` });
    done();
    return ok(null, "Đã lưu thị trường");
  });
}

/* ---------------- Theme & content rules ---------------- */

export async function saveTheme(input: unknown): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("settings.manage");
    const data = z.object({ primary: Hex, sky: Hex, accent: Hex, verified: z.boolean(), note: z.string().trim().max(500).optional() }).parse(input);
    const db = await getDb();
    await db
      .insert(schema.appSettings)
      .values({ key: "theme", value: data })
      .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: data, updatedAt: new Date() } });
    await logActivity(db, { actorId: user.id, action: "theme.update", entityType: "settings", entityId: "theme", summary: `Cập nhật màu thương hiệu ${data.primary} / ${data.sky} / ${data.accent}${data.verified ? " (đã xác nhận)" : ""}` });
    done();
    return ok(null, "Đã cập nhật màu thương hiệu");
  });
}

export async function saveForbiddenTerms(input: unknown): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("settings.manage");
    const { terms } = z.object({ terms: z.string().max(5000) }).parse(input);
    const list = [...new Set(terms.split(/[\n,]/).map((s) => s.trim()).filter(Boolean))].slice(0, 200);
    const db = await getDb();
    await db
      .insert(schema.appSettings)
      .values({ key: "forbidden_terms", value: list })
      .onConflictDoUpdate({ target: schema.appSettings.key, set: { value: list, updatedAt: new Date() } });
    await logActivity(db, { actorId: user.id, action: "settings.forbidden_terms", entityType: "settings", entityId: "forbidden_terms", summary: `Cập nhật ${list.length} từ/cụm từ cần tránh` });
    done();
    return ok(null, `Đã lưu ${list.length} cụm từ`);
  });
}

/* ---------------- Workspace data import (one-time) ---------------- */

/**
 * Loads the workspace business data file (same format as seed/private/workspace.json) into an
 * empty production database. Admin only, runs once, all-or-nothing.
 */
export async function importWorkspaceFile(formData: FormData): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("settings.manage");
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return fail("Chọn file .json.");
    if (file.size > 3 * 1024 * 1024) return fail("File tối đa 3 MB.");
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      return fail("File không phải JSON hợp lệ.");
    }
    const shape = z
      .object({ source: z.string().max(500) })
      .passthrough()
      .refine((d) => ["pillars", "contentItems", "brandEntries", "priceEntries"].some((k) => Array.isArray((d as Record<string, unknown>)[k])), "File không đúng định dạng workspace.");
    const parsed = shape.safeParse(data);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "File không đúng định dạng workspace.");

    const db = await getDb();
    const [flag] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "private_seed_loaded")).limit(1);
    if (flag) return fail("Dữ liệu workspace đã được nạp trước đó. Không nạp lại để tránh trùng lặp.");

    const { importWorkspace } = await import("@/lib/db/seed/private");
    await db.transaction(async (tx) => {
      await importWorkspace(tx as unknown as typeof db, parsed.data as Parameters<typeof importWorkspace>[1]);
      await tx.insert(schema.appSettings).values({ key: "private_seed_loaded", value: { at: new Date().toISOString(), source: parsed.data.source, by: user.email } });
    });
    await logActivity(db, { actorId: user.id, action: "data.import_workspace", entityType: "workspace", summary: `Nạp dữ liệu workspace từ ${file.name}` });
    done();
    return ok(null, "Đã nạp dữ liệu workspace");
  });
}
