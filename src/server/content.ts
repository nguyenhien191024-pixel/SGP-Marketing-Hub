"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, max, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema, type DB } from "@/lib/db";
import { requirePermission, type CurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/rbac";
import { logActivity, notify } from "@/lib/activity";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { ContentCreateSchema, ContentInputSchema, MetricSchema } from "@/lib/validation";
import { approvalInvalidated, checkMove, REVIEW_STATUSES } from "@/lib/workflow";
import { addDays, addMonths, isValidISODate } from "@/lib/dates";
import { snapshotOf } from "@/lib/data/content";
import { contentCode } from "@/lib/utils";

const Uuid = z.string().uuid();

function revalidateContent(id?: string) {
  revalidatePath("/", "layout");
  if (id) revalidatePath(`/studio/${id}`);
}

async function loadItem(db: DB, id: string) {
  const [item] = await db.select().from(schema.contentItems).where(eq(schema.contentItems.id, id)).limit(1);
  return item ?? null;
}

async function statusDefs(db: DB) {
  return db.select().from(schema.workflowStatuses);
}

/* ------------------------------------------------------------------ */
/* Create / update                                                     */
/* ------------------------------------------------------------------ */

export async function createContent(input: unknown): Promise<ActionResult<{ id: string; count: number }>> {
  return safeAction(async () => {
    const user = await requirePermission("content.create");
    const data = ContentCreateSchema.parse(input);
    const db = await getDb();
    const { recurrence, status, ...fields } = data;

    const statuses = await statusDefs(db);
    const initial = status && statuses.some((s) => s.key === status && !s.requiresApproval) ? status : "planned";

    const occurrences = recurrence && recurrence.every !== "none" ? recurrence.count : 1;
    if (occurrences > 1 && !fields.publishDate) {
      return fail("Nội dung lặp lại cần có ngày đăng bắt đầu.");
    }
    const group = occurrences > 1 ? randomUUID() : null;
    const ids: string[] = [];
    for (let i = 0; i < occurrences; i++) {
      const shift = (d: string | null | undefined) => {
        if (!d || i === 0) return d ?? null;
        if (recurrence?.every === "weekly") return addDays(d, 7 * i);
        if (recurrence?.every === "biweekly") return addDays(d, 14 * i);
        return addMonths(d, i);
      };
      const [row] = await db
        .insert(schema.contentItems)
        .values({
          ...fields,
          markets: fields.markets ?? [],
          platforms: fields.platforms ?? [],
          script: fields.script ?? [],
          contentType: fields.contentType ?? "facebook_caption",
          priority: fields.priority ?? "medium",
          publishDate: shift(fields.publishDate),
          deadline: shift(fields.deadline),
          startDate: shift(fields.startDate),
          status: initial,
          recurrenceGroup: group,
          createdById: user.id,
          assigneeId: fields.assigneeId ?? user.id,
        })
        .returning({ id: schema.contentItems.id, seq: schema.contentItems.seq });
      ids.push(row.id);
      await logActivity(db, {
        actorId: user.id,
        action: "content.create",
        entityType: "content",
        entityId: row.id,
        summary: `Tạo nội dung ${contentCode(row.seq)}${group ? " (lặp lại)" : ""}`,
      });
    }
    const assignees = [fields.assigneeId, fields.designerId, fields.editorId].filter((x) => x && x !== user.id);
    await notify(db, assignees, {
      title: "Bạn được giao nội dung mới",
      body: fields.title,
      link: `/studio/${ids[0]}`,
    });
    revalidateContent();
    return ok({ id: ids[0], count: ids.length }, occurrences > 1 ? `Đã tạo ${occurrences} nội dung lặp lại` : "Đã tạo nội dung");
  });
}

/** Partial update (used by Content Studio autosave and inline edits). */
export async function updateContent(id: string, patch: unknown): Promise<ActionResult<{ approvalReset: boolean }>> {
  return safeAction(async () => {
    const user = await requirePermission("content.edit");
    Uuid.parse(id);
    const data = ContentInputSchema.partial().parse(patch);
    const db = await getDb();
    const item = await loadItem(db, id);
    if (!item) return fail("Không tìm thấy nội dung.");

    const values: Partial<typeof schema.contentItems.$inferInsert> = { ...data, updatedAt: new Date() };
    let approvalReset = false;
    if (
      (item.approvalStatus === "approved" || item.approvalStatus === "pending") &&
      approvalInvalidated(item as unknown as Record<string, unknown>, data as Record<string, unknown>)
    ) {
      // Content changed after (or during) review: approval no longer valid.
      values.approvalStatus = "none";
      approvalReset = true;
      const statuses = await statusDefs(db);
      const def = statuses.find((s) => s.key === item.status);
      if (def?.requiresApproval || REVIEW_STATUSES[item.status]) values.status = "revision";
      await db
        .update(schema.approvalRequests)
        .set({ status: "cancelled", decisionNote: "Tự động huỷ: nội dung đã thay đổi", decidedAt: new Date() })
        .where(and(eq(schema.approvalRequests.contentId, id), eq(schema.approvalRequests.status, "pending")));
    }
    await db.update(schema.contentItems).set(values).where(eq(schema.contentItems.id, id));

    const changed = Object.keys(data);
    await logActivity(db, {
      actorId: user.id,
      action: "content.update",
      entityType: "content",
      entityId: id,
      summary: approvalReset
        ? `Cập nhật ${changed.join(", ")} — phê duyệt trước đó không còn hiệu lực`
        : `Cập nhật ${changed.join(", ")}`,
      meta: { fields: changed },
    });
    if (data.publishDate !== undefined || data.title !== undefined || approvalReset) revalidateContent(id);
    return ok({ approvalReset });
  });
}

/* ------------------------------------------------------------------ */
/* Workflow                                                            */
/* ------------------------------------------------------------------ */

export async function moveContent(id: string, status: string, sortOrder?: number): Promise<ActionResult<{ approvalRequested: boolean }>> {
  return safeAction(async () => {
    const user = await requirePermission("content.move");
    Uuid.parse(id);
    const db = await getDb();
    const item = await loadItem(db, id);
    if (!item) return fail("Không tìm thấy nội dung.");
    const statuses = await statusDefs(db);
    if (item.status === status) {
      if (sortOrder !== undefined) await db.update(schema.contentItems).set({ sortOrder }).where(eq(schema.contentItems.id, id));
      return ok({ approvalRequested: false });
    }
    const check = checkMove(status, item.approvalStatus, statuses);
    if (!check.ok) return fail(check.reason);
    if ((status === "scheduled" || status === "published") && !can(user.role, "content.schedule")) {
      return fail("Chỉ Marketing Manager/Admin được chuyển nội dung sang Scheduled/Published.");
    }
    if (status === "published" && !item.publishedUrl) {
      // allowed, but remind
    }

    await db
      .update(schema.contentItems)
      .set({ status, sortOrder: sortOrder ?? item.sortOrder, updatedAt: new Date() })
      .where(eq(schema.contentItems.id, id));
    const from = statuses.find((s) => s.key === item.status)?.label ?? item.status;
    const to = statuses.find((s) => s.key === status)?.label ?? status;
    await logActivity(db, { actorId: user.id, action: "content.move", entityType: "content", entityId: id, summary: `${from} → ${to}` });

    let approvalRequested = false;
    const stage = REVIEW_STATUSES[status];
    if (stage && item.approvalStatus !== "pending") {
      await createApprovalRequest(db, user, { ...item, status }, { stage, reviewerId: null, message: null });
      approvalRequested = true;
    }
    revalidateContent(id);
    return ok({ approvalRequested }, approvalRequested ? "Đã chuyển và tạo yêu cầu duyệt" : undefined);
  });
}

export async function rescheduleContent(id: string, publishDate: string | null): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("content.edit");
    Uuid.parse(id);
    if (publishDate !== null && !isValidISODate(publishDate)) return fail("Ngày không hợp lệ.");
    const db = await getDb();
    const item = await loadItem(db, id);
    if (!item) return fail("Không tìm thấy nội dung.");
    if (item.status === "published" || item.status === "tracking") {
      return fail("Nội dung đã đăng — không thể đổi ngày đăng.");
    }
    await db.update(schema.contentItems).set({ publishDate, updatedAt: new Date() }).where(eq(schema.contentItems.id, id));
    await logActivity(db, {
      actorId: user.id,
      action: "content.reschedule",
      entityType: "content",
      entityId: id,
      summary: `Đổi ngày đăng ${item.publishDate ?? "—"} → ${publishDate ?? "—"}`,
    });
    revalidateContent(id);
    return ok(undefined);
  });
}

export async function duplicateContent(id: string): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("content.create");
    Uuid.parse(id);
    const db = await getDb();
    const item = await loadItem(db, id);
    if (!item) return fail("Không tìm thấy nội dung.");
    const {
      id: _id, seq: _seq, createdAt: _c, updatedAt: _u, status: _s, approvalStatus: _a,
      publishedUrl: _p, currentRevision: _r, recurrenceGroup: _g, feedback: _f, ...rest
    } = item;
    void [_id, _seq, _c, _u, _s, _a, _p, _r, _g, _f];
    const [row] = await db
      .insert(schema.contentItems)
      .values({ ...rest, title: `${item.title} (bản sao)`, status: "planned", approvalStatus: "none", createdById: user.id })
      .returning({ id: schema.contentItems.id, seq: schema.contentItems.seq });
    const versions = await db.select().from(schema.contentVersions).where(eq(schema.contentVersions.contentId, id));
    if (versions.length) {
      await db.insert(schema.contentVersions).values(
        versions.map(({ id: _v, createdAt: _vc, updatedAt: _vu, publishedUrl: _vp, ...v }) => {
          void [_v, _vc, _vu, _vp];
          return { ...v, contentId: row.id };
        }),
      );
    }
    await logActivity(db, {
      actorId: user.id,
      action: "content.duplicate",
      entityType: "content",
      entityId: row.id,
      summary: `Nhân bản từ ${contentCode(item.seq)}`,
    });
    revalidateContent();
    return ok({ id: row.id }, `Đã nhân bản thành ${contentCode(row.seq)}`);
  });
}

const BulkSchema = z.object({
  ids: z.array(Uuid).min(1).max(500),
  action: z.enum(["status", "assignee", "priority", "archive", "duplicate"]),
  value: z.string().max(80).optional(),
});

export async function bulkContentAction(input: unknown): Promise<ActionResult<{ done: number; skipped: number }>> {
  return safeAction(async () => {
    const { ids, action, value } = BulkSchema.parse(input);
    let done = 0;
    let skipped = 0;
    if (action === "status") {
      if (!value) return fail("Chọn trạng thái.");
      for (const id of ids) {
        const r = await moveContent(id, value);
        if (r.ok) done++;
        else skipped++;
      }
    } else if (action === "duplicate") {
      for (const id of ids) {
        const r = await duplicateContent(id);
        if (r.ok) done++;
        else skipped++;
      }
    } else if (action === "archive") {
      const user = await requirePermission("content.delete");
      const db = await getDb();
      await db.update(schema.contentItems).set({ archived: true, updatedAt: new Date() }).where(inArray(schema.contentItems.id, ids));
      for (const id of ids) {
        await logActivity(db, { actorId: user.id, action: "content.archive", entityType: "content", entityId: id, summary: "Lưu trữ (xoá khỏi lịch)" });
      }
      done = ids.length;
    } else {
      const user = await requirePermission("content.edit");
      const db = await getDb();
      if (action === "assignee") {
        const assigneeId = value ? Uuid.parse(value) : null;
        await db.update(schema.contentItems).set({ assigneeId, updatedAt: new Date() }).where(inArray(schema.contentItems.id, ids));
        await notify(db, [assigneeId !== user.id ? assigneeId : null], { title: `Bạn được giao ${ids.length} nội dung`, link: "/calendar?view=table" });
      } else {
        const priority = z.enum(["urgent", "high", "medium", "low"]).parse(value);
        await db.update(schema.contentItems).set({ priority, updatedAt: new Date() }).where(inArray(schema.contentItems.id, ids));
      }
      for (const id of ids) {
        await logActivity(db, { actorId: user.id, action: `content.bulk_${action}`, entityType: "content", entityId: id, summary: `Cập nhật hàng loạt: ${action}` });
      }
      done = ids.length;
    }
    revalidateContent();
    return ok({ done, skipped }, `Đã xử lý ${done} nội dung${skipped ? `, bỏ qua ${skipped}` : ""}`);
  });
}

export async function archiveContent(id: string): Promise<ActionResult> {
  return safeAction(async () => {
    const r = await bulkContentAction({ ids: [id], action: "archive" });
    return r.ok ? ok(undefined, "Đã lưu trữ nội dung") : r;
  });
}

/* ------------------------------------------------------------------ */
/* Revisions & approval                                                */
/* ------------------------------------------------------------------ */

async function saveRevisionInternal(db: DB, user: CurrentUser, item: typeof schema.contentItems.$inferSelect, note: string | null) {
  const [{ last }] = await db
    .select({ last: max(schema.contentRevisions.revision) })
    .from(schema.contentRevisions)
    .where(eq(schema.contentRevisions.contentId, item.id));
  const revision = (last ?? 0) + 1;
  await db.insert(schema.contentRevisions).values({
    contentId: item.id,
    revision,
    snapshot: snapshotOf(item),
    note,
    createdById: user.id,
  });
  await db.update(schema.contentItems).set({ currentRevision: revision }).where(eq(schema.contentItems.id, item.id));
  return revision;
}

export async function saveRevision(id: string, note?: string): Promise<ActionResult<{ revision: number }>> {
  return safeAction(async () => {
    const user = await requirePermission("content.edit");
    Uuid.parse(id);
    const db = await getDb();
    const item = await loadItem(db, id);
    if (!item) return fail("Không tìm thấy nội dung.");
    const revision = await saveRevisionInternal(db, user, item, note?.slice(0, 300) || null);
    await logActivity(db, { actorId: user.id, action: "content.revision", entityType: "content", entityId: id, summary: `Lưu phiên bản v${revision}` });
    revalidateContent(id);
    return ok({ revision }, `Đã lưu phiên bản v${revision}`);
  });
}

export async function restoreRevision(id: string, revision: number): Promise<ActionResult> {
  return safeAction(async () => {
    await requirePermission("content.edit");
    Uuid.parse(id);
    const db = await getDb();
    const [rev] = await db
      .select()
      .from(schema.contentRevisions)
      .where(and(eq(schema.contentRevisions.contentId, id), eq(schema.contentRevisions.revision, revision)))
      .limit(1);
    if (!rev) return fail("Không tìm thấy phiên bản.");
    const s = rev.snapshot as Record<string, unknown>;
    const r = await updateContent(id, {
      title: s.title,
      hook: s.hook ?? "",
      caption: s.caption ?? "",
      cta: s.cta ?? "",
      hashtags: s.hashtags ?? "",
      script: s.script ?? [],
      designBrief: s.designBrief ?? "",
      motionBrief: s.motionBrief ?? "",
    });
    if (!r.ok) return r;
    return ok(undefined, `Đã khôi phục nội dung từ v${revision}`);
  });
}

async function createApprovalRequest(
  db: DB,
  user: CurrentUser,
  item: typeof schema.contentItems.$inferSelect,
  opts: { stage: "internal" | "client"; reviewerId: string | null; message: string | null },
) {
  const revision = await saveRevisionInternal(db, user, item, `Gửi duyệt (${opts.stage === "client" ? "Client" : "Internal"})`);
  await db
    .update(schema.approvalRequests)
    .set({ status: "cancelled", decisionNote: "Thay bằng yêu cầu mới", decidedAt: new Date() })
    .where(and(eq(schema.approvalRequests.contentId, item.id), eq(schema.approvalRequests.status, "pending")));
  await db.insert(schema.approvalRequests).values({
    contentId: item.id,
    revision,
    stage: opts.stage,
    requestedById: user.id,
    reviewerId: opts.reviewerId,
    message: opts.message,
  });
  await db.update(schema.contentItems).set({ approvalStatus: "pending" }).where(eq(schema.contentItems.id, item.id));
  await logActivity(db, {
    actorId: user.id,
    action: "approval.request",
    entityType: "content",
    entityId: item.id,
    summary: `Gửi duyệt ${opts.stage === "client" ? "Client" : "Internal"} — v${revision}`,
  });

  let recipients: string[] = [];
  if (opts.reviewerId) recipients = [opts.reviewerId];
  else {
    const reviewers = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(inArray(schema.users.role, ["reviewer", "marketing_manager", "admin"]), eq(schema.users.active, true)));
    recipients = reviewers.map((r) => r.id).filter((x) => x !== user.id);
  }
  await notify(db, recipients, { title: "Có nội dung chờ duyệt", body: item.title, link: `/approvals?focus=${item.id}` });
}

const RequestApprovalSchema = z.object({
  contentId: Uuid,
  stage: z.enum(["internal", "client"]),
  reviewerId: z.string().uuid().nullable().optional(),
  message: z.string().max(2000).optional(),
});

export async function requestApproval(input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("approval.request");
    const data = RequestApprovalSchema.parse(input);
    const db = await getDb();
    const item = await loadItem(db, data.contentId);
    if (!item) return fail("Không tìm thấy nội dung.");
    if (!item.caption && !item.hook && (item.script ?? []).length === 0 && !item.designBrief) {
      return fail("Nội dung còn trống (chưa có hook, caption, script hoặc brief) — chưa thể gửi duyệt.");
    }
    const status = data.stage === "client" ? "client_review" : "internal_review";
    await db.update(schema.contentItems).set({ status, updatedAt: new Date() }).where(eq(schema.contentItems.id, item.id));
    await createApprovalRequest(db, user, item, { stage: data.stage, reviewerId: data.reviewerId ?? null, message: data.message?.trim() || null });
    revalidateContent(item.id);
    return ok(undefined, "Đã gửi yêu cầu duyệt");
  });
}

const DecisionSchema = z.object({
  requestId: Uuid,
  decision: z.enum(["approved", "changes_requested", "rejected"]),
  note: z.string().max(5000).optional(),
});

export async function decideApproval(input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("approval.decide");
    const { requestId, decision, note } = DecisionSchema.parse(input);
    const db = await getDb();
    const [req] = await db.select().from(schema.approvalRequests).where(eq(schema.approvalRequests.id, requestId)).limit(1);
    if (!req) return fail("Không tìm thấy yêu cầu duyệt.");
    if (req.status !== "pending") return fail("Yêu cầu này đã được xử lý hoặc đã huỷ.");
    if (decision !== "approved" && !note?.trim()) return fail("Vui lòng ghi rõ lý do / feedback khi yêu cầu sửa hoặc từ chối.");
    const item = await loadItem(db, req.contentId);
    if (!item) return fail("Không tìm thấy nội dung.");
    if (item.currentRevision !== req.revision) {
      return fail("Nội dung đã thay đổi sau khi gửi duyệt. Người tạo cần gửi duyệt lại.");
    }

    await db
      .update(schema.approvalRequests)
      .set({ status: decision, decisionNote: note?.trim() || null, decidedAt: new Date(), reviewerId: req.reviewerId ?? user.id })
      .where(eq(schema.approvalRequests.id, requestId));

    const nextStatus = decision === "approved" ? "approved" : "revision";
    await db
      .update(schema.contentItems)
      .set({
        approvalStatus: decision,
        status: nextStatus,
        feedback: note?.trim() ? note.trim() : item.feedback,
        updatedAt: new Date(),
      })
      .where(eq(schema.contentItems.id, item.id));

    const label = { approved: "Đã duyệt", changes_requested: "Yêu cầu sửa", rejected: "Từ chối" }[decision];
    await logActivity(db, {
      actorId: user.id,
      action: `approval.${decision}`,
      entityType: "content",
      entityId: item.id,
      summary: `${label} v${req.revision}${note ? `: ${note.slice(0, 140)}` : ""}`,
    });
    await notify(db, [req.requestedById, item.assigneeId].filter((x) => x !== user.id), {
      title: `${label}: ${item.title}`,
      body: note?.slice(0, 200),
      link: `/studio/${item.id}`,
    });
    revalidateContent(item.id);
    return ok(undefined, label);
  });
}

/* ------------------------------------------------------------------ */
/* Checklist, comments, attachments, platform versions, metrics        */
/* ------------------------------------------------------------------ */

export async function addChecklistItem(contentId: string, text: string): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("content.edit");
    Uuid.parse(contentId);
    const value = z.string().trim().min(1).max(300).parse(text);
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.checklistItems).where(eq(schema.checklistItems.contentId, contentId));
    await db.insert(schema.checklistItems).values({ contentId, text: value, sortOrder: n });
    await logActivity(db, { actorId: user.id, action: "checklist.add", entityType: "content", entityId: contentId, summary: `Thêm checklist: ${value}` });
    revalidatePath(`/studio/${contentId}`);
    return ok(undefined);
  });
}

export async function toggleChecklistItem(itemId: string, done: boolean): Promise<ActionResult> {
  return safeAction(async () => {
    await requirePermission("content.move");
    Uuid.parse(itemId);
    const db = await getDb();
    const [row] = await db.update(schema.checklistItems).set({ done }).where(eq(schema.checklistItems.id, itemId)).returning();
    if (row) revalidatePath(`/studio/${row.contentId}`);
    return ok(undefined);
  });
}

export async function deleteChecklistItem(itemId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requirePermission("content.edit");
    Uuid.parse(itemId);
    const db = await getDb();
    const [row] = await db.delete(schema.checklistItems).where(eq(schema.checklistItems.id, itemId)).returning();
    if (row) revalidatePath(`/studio/${row.contentId}`);
    return ok(undefined);
  });
}

export async function addComment(contentId: string, body: string): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("content.view");
    Uuid.parse(contentId);
    const text = z.string().trim().min(1, "Nhập nội dung bình luận").max(5000).parse(body);
    const db = await getDb();
    const item = await loadItem(db, contentId);
    if (!item) return fail("Không tìm thấy nội dung.");
    await db.insert(schema.comments).values({ contentId, authorId: user.id, body: text });
    await logActivity(db, { actorId: user.id, action: "comment.add", entityType: "content", entityId: contentId, summary: "Bình luận" });
    await notify(db, [item.assigneeId, item.designerId, item.editorId, item.createdById].filter((x) => x !== user.id), {
      title: `${user.name} bình luận`,
      body: text.slice(0, 160),
      link: `/studio/${contentId}?tab=discussion`,
    });
    revalidatePath(`/studio/${contentId}`);
    return ok(undefined);
  });
}

export async function addAttachment(contentId: string, input: { label: string; url: string; kind: string }): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("content.edit");
    Uuid.parse(contentId);
    const data = z
      .object({
        label: z.string().trim().min(1, "Nhập tên tài nguyên").max(200),
        url: z.string().trim().url("Link không hợp lệ").refine((u) => /^https?:\/\//.test(u), "Chỉ chấp nhận http(s)"),
        kind: z.enum(["drive", "design", "footage", "reference", "link"]),
      })
      .parse(input);
    const db = await getDb();
    await db.insert(schema.attachments).values({ ...data, contentId, addedById: user.id });
    await logActivity(db, { actorId: user.id, action: "attachment.add", entityType: "content", entityId: contentId, summary: `Đính kèm: ${data.label}` });
    revalidatePath(`/studio/${contentId}`);
    return ok(undefined);
  });
}

export async function deleteAttachment(id: string): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("content.edit");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.attachments).where(eq(schema.attachments.id, id)).returning();
    if (row) {
      await logActivity(db, { actorId: user.id, action: "attachment.delete", entityType: "content", entityId: row.contentId, summary: `Xoá đính kèm: ${row.label}` });
      revalidatePath(`/studio/${row.contentId}`);
    }
    return ok(undefined);
  });
}

const VersionSchema = z.object({
  platform: z.string().min(1).max(40),
  hook: z.string().max(1000).optional(),
  caption: z.string().max(20000).optional(),
  cta: z.string().max(1000).optional(),
  hashtags: z.string().max(1000).optional(),
  publishDate: z.string().refine((s) => s === "" || isValidISODate(s)).optional(),
  publishTime: z.string().refine((s) => s === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(s)).optional(),
  publishedUrl: z.string().refine((s) => s === "" || /^https?:\/\//.test(s), "Link không hợp lệ").optional(),
});

export async function upsertPlatformVersion(contentId: string, versionId: string | null, input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("content.edit");
    Uuid.parse(contentId);
    const d = VersionSchema.parse(input);
    const values = {
      platform: d.platform,
      hook: d.hook || null,
      caption: d.caption || null,
      cta: d.cta || null,
      hashtags: d.hashtags || null,
      publishDate: d.publishDate || null,
      publishTime: d.publishTime || null,
      publishedUrl: d.publishedUrl || null,
      updatedAt: new Date(),
    };
    const db = await getDb();
    if (versionId) {
      Uuid.parse(versionId);
      await db
        .update(schema.contentVersions)
        .set(values)
        .where(and(eq(schema.contentVersions.id, versionId), eq(schema.contentVersions.contentId, contentId)));
    } else {
      await db.insert(schema.contentVersions).values({ ...values, contentId });
      const item = await loadItem(db, contentId);
      if (item && !item.platforms.includes(d.platform)) {
        await db.update(schema.contentItems).set({ platforms: [...item.platforms, d.platform] }).where(eq(schema.contentItems.id, contentId));
      }
    }
    await logActivity(db, { actorId: user.id, action: "content.version", entityType: "content", entityId: contentId, summary: `Cập nhật phiên bản ${d.platform}` });
    revalidatePath(`/studio/${contentId}`);
    return ok(undefined, "Đã lưu phiên bản nền tảng");
  });
}

export async function deletePlatformVersion(versionId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await requirePermission("content.edit");
    Uuid.parse(versionId);
    const db = await getDb();
    const [row] = await db.delete(schema.contentVersions).where(eq(schema.contentVersions.id, versionId)).returning();
    if (row) revalidatePath(`/studio/${row.contentId}`);
    return ok(undefined);
  });
}

export async function addContentMetric(input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await requirePermission("metrics.edit");
    const data = MetricSchema.parse(input);
    const db = await getDb();
    await db.insert(schema.contentMetrics).values(data);
    await logActivity(db, {
      actorId: user.id,
      action: "metrics.add",
      entityType: "content",
      entityId: data.contentId,
      summary: `Nhập số liệu ${data.platform} ngày ${data.capturedAt} (nguồn: ${data.source})`,
    });
    revalidateContent(data.contentId);
    return ok(undefined, "Đã lưu số liệu");
  });
}
