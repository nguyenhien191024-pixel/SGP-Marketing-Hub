"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requirePermission } from "@/lib/auth/dal";
import { logActivity } from "@/lib/activity";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { ChannelMetricSchema, KpiTargetSchema } from "@/lib/validation";
import { METRIC_LABELS, mapMetricHeaders, normalizeUrl, readMetricRow, type MetricColumn, type ParsedMetricRow } from "@/lib/metrics";
import { readSheetRows } from "@/lib/sheet-reader";
import { cellText } from "@/lib/import-map";
import { todayVN } from "@/lib/dates";
import { contentCode } from "@/lib/utils";

const Uuid = z.string().uuid();
const done = () => revalidatePath("/", "layout");
const label = (m: string) => METRIC_LABELS[m] ?? m;

/* ------------------------------------------------------------------ */
/* Channel (page-level) metrics                                         */
/* ------------------------------------------------------------------ */

export async function saveChannelMetric(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("metrics.edit");
    const data = ChannelMetricSchema.parse(input);
    const db = await getDb();
    const [platform] = await db.select().from(schema.platforms).where(eq(schema.platforms.key, data.platform)).limit(1);
    if (!platform) return fail("Nền tảng không tồn tại.", { platform: "Chọn nền tảng trong danh sách" });
    let rowId = id;
    if (id) {
      Uuid.parse(id);
      const [row] = await db.update(schema.channelMetrics).set(data).where(eq(schema.channelMetrics.id, id)).returning({ id: schema.channelMetrics.id });
      if (!row) return fail("Không tìm thấy số liệu.");
    } else {
      const [row] = await db.insert(schema.channelMetrics).values(data).returning({ id: schema.channelMetrics.id });
      rowId = row.id;
    }
    await logActivity(db, {
      actorId: user.id,
      action: id ? "channel_metric.update" : "channel_metric.create",
      entityType: "channel_metric",
      entityId: rowId,
      summary: `${id ? "Sửa" : "Nhập"} ${platform.name} · ${label(data.metric)} = ${data.value} (${data.periodStart} → ${data.periodEnd}, nguồn: ${data.source})`,
    });
    done();
    return ok({ id: rowId! }, "Đã lưu số liệu kênh");
  });
}

export async function deleteChannelMetric(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("metrics.edit");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.channelMetrics).where(eq(schema.channelMetrics.id, id)).returning();
    if (!row) return fail("Không tìm thấy số liệu.");
    await logActivity(db, {
      actorId: user.id,
      action: "channel_metric.delete",
      entityType: "channel_metric",
      entityId: id,
      summary: `Xoá số liệu ${row.platform} · ${label(row.metric)} = ${row.value} (${row.periodStart} → ${row.periodEnd})`,
    });
    done();
    return ok(null, "Đã xoá số liệu");
  });
}

/* ------------------------------------------------------------------ */
/* KPI targets — a strategic decision, so managers only                 */
/* ------------------------------------------------------------------ */

export async function saveKpiTarget(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const user = await requirePermission("strategy.manage");
    const data = KpiTargetSchema.parse(input);
    const db = await getDb();
    let rowId = id;
    if (id) {
      Uuid.parse(id);
      const [row] = await db.update(schema.kpiTargets).set(data).where(eq(schema.kpiTargets.id, id)).returning({ id: schema.kpiTargets.id });
      if (!row) return fail("Không tìm thấy KPI.");
    } else {
      const [row] = await db.insert(schema.kpiTargets).values(data).returning({ id: schema.kpiTargets.id });
      rowId = row.id;
    }
    await logActivity(db, {
      actorId: user.id,
      action: id ? "kpi.update" : "kpi.create",
      entityType: "kpi_target",
      entityId: rowId,
      summary: `${id ? "Sửa" : "Thêm"} KPI ${data.period} ${data.platform} · ${label(data.metric)} = ${data.target} (${data.status === "approved" ? "đã duyệt" : "đề xuất"})`,
    });
    done();
    return ok({ id: rowId! }, "Đã lưu KPI");
  });
}

export async function deleteKpiTarget(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("strategy.manage");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.kpiTargets).where(eq(schema.kpiTargets.id, id)).returning();
    if (!row) return fail("Không tìm thấy KPI.");
    await logActivity(db, {
      actorId: user.id,
      action: "kpi.delete",
      entityType: "kpi_target",
      entityId: id,
      summary: `Xoá KPI ${row.period} ${row.platform} · ${label(row.metric)} = ${row.target}`,
    });
    done();
    return ok(null, "Đã xoá KPI");
  });
}

/* ------------------------------------------------------------------ */
/* Content metrics                                                      */
/* ------------------------------------------------------------------ */

export async function deleteContentMetric(id: string): Promise<ActionResult<null>> {
  return safeAction(async () => {
    const user = await requirePermission("metrics.edit");
    Uuid.parse(id);
    const db = await getDb();
    const [row] = await db.delete(schema.contentMetrics).where(eq(schema.contentMetrics.id, id)).returning();
    if (!row) return fail("Không tìm thấy số liệu.");
    await logActivity(db, {
      actorId: user.id,
      action: "metrics.delete",
      entityType: "content",
      entityId: row.contentId,
      summary: `Xoá lần đo ${row.platform} ngày ${row.capturedAt} (nguồn: ${row.source})`,
    });
    done();
    return ok(null, "Đã xoá lần đo");
  });
}

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 2000;

export type MetricImportReport = {
  imported: number;
  skipped: { row: number; reason: string }[];
  headerRow: number;
  mapped: MetricColumn[];
};

function plainCell(c: unknown): unknown {
  if (typeof c === "number" || c instanceof Date) return c;
  if (c && typeof c === "object" && "result" in c) return plainCell((c as { result: unknown }).result);
  return cellText(c, 500) ?? "";
}

/**
 * Imports per-content metrics from CSV/XLSX. Each row must identify the content by its code
 * (SGP-0001) or published link, and carry a source — from the file or the form's default source.
 * Invalid rows are reported and skipped; valid rows are written in one transaction.
 */
export async function importContentMetrics(formData: FormData): Promise<ActionResult<MetricImportReport>> {
  return safeAction(async () => {
    const user = await requirePermission("metrics.edit");
    const file = formData.get("file");
    const defaultSource = String(formData.get("source") ?? "").trim().slice(0, 200);
    const defaultPlatform = String(formData.get("platform") ?? "").trim();
    const defaultDate = String(formData.get("capturedAt") ?? "").trim() || todayVN();
    if (!(file instanceof File) || file.size === 0) return fail("Chọn file CSV hoặc Excel (.xlsx).");
    if (file.size > MAX_BYTES) return fail("File vượt quá 2 MB.");
    if (!/\.(csv|xlsx)$/i.test(file.name)) return fail("Chỉ hỗ trợ .csv và .xlsx.");

    let rows: unknown[][];
    try {
      rows = (await readSheetRows(file)).map((r) => r.map(plainCell));
    } catch {
      return fail("Không đọc được file. Kiểm tra định dạng và thử lại.");
    }

    let headerIdx = -1;
    let columns: (MetricColumn | null)[] = [];
    for (let i = 0; i < Math.min(6, rows.length); i++) {
      const mapped = mapMetricHeaders(rows[i].map((c) => String(c ?? "")));
      if ((mapped.includes("code") || mapped.includes("url")) && mapped.filter(Boolean).length >= 2) {
        headerIdx = i;
        columns = mapped;
        break;
      }
    }
    if (headerIdx < 0) return fail("Không nhận diện được dòng tiêu đề. Cần cột “Content ID” (SGP-0001) hoặc “Published URL”, và ít nhất một cột số liệu. Tải file mẫu để xem.");
    const body = rows.slice(headerIdx + 1);
    if (body.length > MAX_ROWS) return fail(`Tối đa ${MAX_ROWS} dòng mỗi lần.`);

    const db = await getDb();
    const [platforms, items, versions] = await Promise.all([
      db.select({ key: schema.platforms.key, name: schema.platforms.name }).from(schema.platforms),
      db.select({ id: schema.contentItems.id, seq: schema.contentItems.seq, publishedUrl: schema.contentItems.publishedUrl, platforms: schema.contentItems.platforms }).from(schema.contentItems),
      db.select({ contentId: schema.contentVersions.contentId, platform: schema.contentVersions.platform, publishedUrl: schema.contentVersions.publishedUrl }).from(schema.contentVersions),
    ]);
    const bySeq = new Map(items.map((i) => [i.seq, i]));
    const byUrl = new Map<string, { id: string; platform: string | null }>();
    for (const i of items) {
      const u = normalizeUrl(i.publishedUrl);
      if (u) byUrl.set(u, { id: i.id, platform: i.platforms.length === 1 ? i.platforms[0] : null });
    }
    for (const v of versions) {
      const u = normalizeUrl(v.publishedUrl);
      if (u) byUrl.set(u, { id: v.contentId, platform: v.platform });
    }
    const platformKey = (raw: string | null) => {
      if (!raw) return null;
      const t = raw.replace(/_/g, " ");
      return platforms.find((p) => p.key === raw || p.name.toLowerCase() === t)?.key ?? null;
    };

    const report: MetricImportReport = { imported: 0, skipped: [], headerRow: headerIdx + 1, mapped: columns.filter((c): c is MetricColumn => Boolean(c)) };
    const inserts: (typeof schema.contentMetrics.$inferInsert)[] = [];

    for (const [i, raw] of body.entries()) {
      const rowNo = headerIdx + 2 + i;
      if (!raw.some((c) => String(c ?? "").trim())) continue;
      const parsed = readMetricRow(raw, columns);
      if (!parsed.ok) {
        report.skipped.push({ row: rowNo, reason: parsed.reason });
        continue;
      }
      const r: ParsedMetricRow = parsed.row;
      let contentId: string | null = null;
      let urlPlatform: string | null = null;
      if (r.code !== null) {
        const item = bySeq.get(r.code);
        if (!item) {
          report.skipped.push({ row: rowNo, reason: `Không có nội dung ${contentCode(r.code)}` });
          continue;
        }
        contentId = item.id;
        if (item.platforms.length === 1) urlPlatform = item.platforms[0];
      } else {
        const hit = byUrl.get(normalizeUrl(r.url) ?? "");
        if (!hit) {
          report.skipped.push({ row: rowNo, reason: "Link bài chưa gắn với nội dung nào (điền Published URL trong Content Studio trước)" });
          continue;
        }
        contentId = hit.id;
        urlPlatform = hit.platform;
      }
      const platform = r.platform ? platformKey(r.platform) : platformKey(defaultPlatform) ?? urlPlatform;
      if (!platform) {
        report.skipped.push({ row: rowNo, reason: r.platform ? `Nền tảng “${r.platform}” không có trong Settings` : "Thiếu nền tảng" });
        continue;
      }
      const source = r.source ?? defaultSource;
      if (source.length < 2) {
        report.skipped.push({ row: rowNo, reason: "Thiếu nguồn số liệu (thêm cột Source hoặc điền ở ô Nguồn mặc định)" });
        continue;
      }
      inserts.push({ contentId, platform, capturedAt: r.capturedAt ?? defaultDate, source, ...r.values });
    }

    if (inserts.length) {
      await db.transaction(async (tx) => {
        for (let i = 0; i < inserts.length; i += 200) await tx.insert(schema.contentMetrics).values(inserts.slice(i, i + 200));
      });
    }
    report.imported = inserts.length;
    await logActivity(db, {
      actorId: user.id,
      action: "metrics.import",
      entityType: "content_metric",
      summary: `Import số liệu nội dung từ ${file.name.slice(0, 80)}: ${inserts.length} dòng, bỏ qua ${report.skipped.length}`,
    });
    done();
    return ok(report, inserts.length ? `Đã nhập ${inserts.length} dòng số liệu` : "Không có dòng hợp lệ");
  });
}
