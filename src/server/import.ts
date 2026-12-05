"use server";

import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { requirePermission } from "@/lib/auth/dal";
import { logActivity } from "@/lib/activity";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { cellText, mapHeaders, mapStatus, parseDateCell, parseTimeCell, pillarCodeOf, splitCell } from "@/lib/import-map";
import { todayVN } from "@/lib/dates";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 2000;

export type ImportReport = { created: number; skipped: { row: number; reason: string }[]; headerRow: number; mapped: string[] };

async function readRows(file: File): Promise<unknown[][]> {
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  if (name.endsWith(".csv")) {
    const Papa = (await import("papaparse")).default;
    const parsed = Papa.parse<string[]>(buf.toString("utf8").replace(/^﻿/, ""), { skipEmptyLines: "greedy" });
    return parsed.data;
  }
  if (name.endsWith(".xlsx")) {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const rows: unknown[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const values = row.values as unknown[];
      rows.push(values.slice(1));
    });
    return rows;
  }
  throw new Error("UNSUPPORTED");
}

export async function importContent(formData: FormData): Promise<ActionResult<ImportReport>> {
  return safeAction(async () => {
    const user = await requirePermission("data.import");
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return fail("Chọn file CSV hoặc Excel (.xlsx).");
    if (file.size > MAX_BYTES) return fail("File vượt quá 5 MB.");
    if (!/\.(csv|xlsx)$/i.test(file.name)) return fail("Chỉ hỗ trợ .csv và .xlsx.");

    let rows: unknown[][];
    try {
      rows = await readRows(file);
    } catch {
      return fail("Không đọc được file. Kiểm tra định dạng và thử lại.");
    }
    if (rows.length < 2) return fail("File không có dữ liệu.");

    // Find the header row (SGP sheets have a title row above the header).
    let headerIdx = -1;
    let fields: ReturnType<typeof mapHeaders> = [];
    for (let i = 0; i < Math.min(6, rows.length); i++) {
      const mapped = mapHeaders(rows[i].map((c) => cellText(c, 200) ?? ""));
      if (mapped.filter(Boolean).length >= 3 && mapped.includes("title")) {
        headerIdx = i;
        fields = mapped;
        break;
      }
    }
    if (headerIdx < 0) return fail("Không nhận diện được dòng tiêu đề cột. Cần tối thiểu cột Title và 2 cột khác (xem file Export mẫu).");

    const body = rows.slice(headerIdx + 1);
    if (body.length > MAX_ROWS) return fail(`Tối đa ${MAX_ROWS} dòng mỗi lần import.`);

    const db = await getDb();
    const [pillars, angles, campaigns, users, platforms, markets, statuses] = await Promise.all([
      db.select().from(schema.pillars),
      db.select().from(schema.angles),
      db.select().from(schema.campaigns),
      db.select().from(schema.users),
      db.select().from(schema.platforms),
      db.select().from(schema.markets),
      db.select().from(schema.workflowStatuses),
    ]);
    const lc = (s: string) => s.trim().toLowerCase();
    const findUser = (v: unknown) => {
      const t = cellText(v);
      if (!t) return null;
      return users.find((u) => lc(u.name) === lc(t) || lc(u.email) === lc(t))?.id ?? null;
    };
    const today = todayVN();

    const report: ImportReport = { created: 0, skipped: [], headerRow: headerIdx + 1, mapped: fields.filter((f): f is NonNullable<typeof f> => Boolean(f)) };

    for (const [i, raw] of body.entries()) {
      const rowNo = headerIdx + 2 + i;
      const get = (f: string) => {
        const idx = fields.indexOf(f as never);
        return idx >= 0 ? raw[idx] : undefined;
      };
      const title = cellText(get("title"), 300);
      if (!title) {
        if (raw.some((c) => cellText(c))) report.skipped.push({ row: rowNo, reason: "Thiếu tiêu đề" });
        continue;
      }
      const rawDate = get("publishDate");
      const publishDate = parseDateCell(rawDate);
      if (cellText(rawDate) && !publishDate) {
        report.skipped.push({ row: rowNo, reason: `Ngày đăng không hợp lệ: ${cellText(rawDate)}` });
        continue;
      }
      const code = pillarCodeOf(get("pillar"));
      const pillarText = cellText(get("pillar"));
      const pillar = pillars.find((p) => (code && p.code.toUpperCase() === code) || (pillarText && lc(p.name) === lc(pillarText)));
      const angleText = cellText(get("angle"));
      const angle = angleText
        ? angles.find((a) => (!pillar || a.pillarId === pillar.id) && (lc(a.name) === lc(angleText) || (a.code && lc(a.code) === lc(angleText))))
        : undefined;
      const campaignText = cellText(get("campaign"));
      const campaign = campaignText ? campaigns.find((c) => lc(c.name) === lc(campaignText)) : undefined;

      let status = mapStatus(cellText(get("status")), statuses);
      let approvalStatus = "none";
      const publishedUrlRaw = cellText(get("publishedUrl"));
      const publishedUrl = publishedUrlRaw && /^https?:\/\//.test(publishedUrlRaw) ? publishedUrlRaw : null;
      let notes = cellText(get("notes"));
      const requiresApproval = statuses.find((s) => s.key === status)?.requiresApproval;
      if (requiresApproval) {
        if (status === "published" || status === "tracking") {
          if ((publishDate && publishDate <= today) || publishedUrl) {
            approvalStatus = "approved";
            notes = [notes, "Import: nội dung đã đăng trước khi dùng hệ thống."].filter(Boolean).join("\n");
          } else {
            status = "planned";
          }
        } else {
          status = "planned";
        }
      }

      const toKeys = (v: unknown, list: { key: string; name: string }[]) =>
        splitCell(v)
          .map((t) => list.find((x) => lc(x.key) === lc(t) || lc(x.name) === lc(t))?.key)
          .filter((x): x is string => Boolean(x));
      const platformKeys = toKeys(get("platforms"), platforms);
      const extraLink = publishedUrlRaw && !publishedUrl ? `Link/ghi chú gốc: ${publishedUrlRaw}` : null;
      if (extraLink) notes = [notes, extraLink].filter(Boolean).join("\n");

      const [row] = await db
        .insert(schema.contentItems)
        .values({
          title,
          pillarId: pillar?.id ?? null,
          angleId: angle?.id ?? null,
          campaignId: campaign?.id ?? null,
          topic: cellText(get("topic"), 500) ?? (angleText && !angle ? angleText : null),
          insight: cellText(get("insight"), 2000),
          objective: cellText(get("objective"), 500),
          funnelStage: (["awareness", "consideration", "conversion", "retention"] as const).find((f) => f === lc(cellText(get("funnelStage")) ?? "")) ?? null,
          markets: toKeys(get("markets"), markets),
          platforms: platformKeys.length ? platformKeys : ["facebook"],
          format: cellText(get("format"), 40),
          hook: cellText(get("hook"), 1000),
          caption: cellText(get("caption")),
          cta: cellText(get("cta"), 1000),
          hashtags: cellText(get("hashtags"), 1000),
          designBrief: cellText(get("designBrief")),
          motionBrief: cellText(get("motionBrief")),
          referenceLink: (() => { const v = cellText(get("referenceLink")); return v && /^https?:\/\//.test(v) ? v : null; })(),
          footageLink: (() => { const v = cellText(get("footageLink")); return v && /^https?:\/\//.test(v) ? v : null; })(),
          assigneeId: findUser(get("assignee")),
          designerId: findUser(get("designer")),
          editorId: findUser(get("editor")),
          startDate: parseDateCell(get("startDate")),
          deadline: parseDateCell(get("deadline")),
          publishDate,
          publishTime: parseTimeCell(get("publishTime")),
          status,
          approvalStatus,
          priority: (["urgent", "high", "medium", "low"] as const).find((p) => p === lc(cellText(get("priority")) ?? "")) ?? "medium",
          feedback: cellText(get("feedback"), 5000),
          publishedUrl,
          performanceNote: cellText(get("performanceNote"), 5000),
          notes,
          createdById: user.id,
        })
        .returning({ id: schema.contentItems.id });
      await logActivity(db, { actorId: user.id, action: "content.import", entityType: "content", entityId: row.id, summary: `Import từ ${file.name} (dòng ${rowNo})` });
      report.created++;
    }

    revalidatePath("/", "layout");
    return ok(report, `Đã import ${report.created} nội dung${report.skipped.length ? `, bỏ qua ${report.skipped.length} dòng` : ""}`);
  });
}
