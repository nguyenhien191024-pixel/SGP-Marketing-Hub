import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/rbac";
import { getDb, schema } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { listContent, readFilters } from "@/lib/data/content";
import { getLookups } from "@/lib/data/lookups";
import { EXPORT_COLUMNS } from "@/lib/import-map";
import { endOfMonth, isValidISODate, startOfMonth, todayVN } from "@/lib/dates";
import { contentCode } from "@/lib/utils";
import { inArray } from "drizzle-orm";

/** Neutralise spreadsheet formula injection (=, +, -, @ at start of cell). */
function safeCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user.role, "data.export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const anchor = sp.date && isValidISODate(sp.date) ? sp.date : todayVN();
  const all = sp.scope === "all";
  const rows = await listContent({
    ...readFilters(sp),
    ...(all ? {} : { from: startOfMonth(anchor), to: endOfMonth(anchor), includeUnscheduled: true }),
  });
  const lookups = await getLookups();
  const db = await getDb();
  const full = rows.length
    ? await db.select().from(schema.contentItems).where(inArray(schema.contentItems.id, rows.map((r) => r.id)))
    : [];
  const byId = new Map(full.map((f) => [f.id, f]));
  const name = (id: string | null) => lookups.users.find((u) => u.id === id)?.name ?? "";

  const data = rows.map((r) => {
    const c = byId.get(r.id)!;
    const pillar = lookups.pillars.find((p) => p.id === c.pillarId);
    const record: Record<string, string> = {
      code: contentCode(c.seq),
      title: c.title,
      campaign: lookups.campaigns.find((x) => x.id === c.campaignId)?.name ?? "",
      pillar: pillar ? `${pillar.code}. ${pillar.name}` : "",
      angle: lookups.angles.find((a) => a.id === c.angleId)?.name ?? "",
      topic: c.topic ?? "",
      insight: c.insight ?? "",
      objective: c.objective ?? "",
      funnelStage: c.funnelStage ?? "",
      markets: c.markets.map((m) => lookups.markets.find((x) => x.key === m)?.name ?? m).join(", "),
      platforms: c.platforms.map((p) => lookups.platforms.find((x) => x.key === p)?.name ?? p).join(", "),
      format: c.format ?? "",
      hook: c.hook ?? "",
      caption: c.caption ?? "",
      cta: c.cta ?? "",
      hashtags: c.hashtags ?? "",
      designBrief: c.designBrief ?? "",
      motionBrief: c.motionBrief ?? "",
      referenceLink: c.referenceLink ?? "",
      footageLink: c.footageLink ?? "",
      assignee: name(c.assigneeId),
      designer: name(c.designerId),
      editor: name(c.editorId),
      startDate: c.startDate ?? "",
      deadline: c.deadline ?? "",
      publishDate: c.publishDate ?? "",
      publishTime: c.publishTime ?? "",
      status: lookups.statuses.find((s) => s.key === c.status)?.label ?? c.status,
      priority: c.priority,
      approvalStatus: c.approvalStatus,
      feedback: c.feedback ?? "",
      publishedUrl: c.publishedUrl ?? "",
      performanceNote: c.performanceNote ?? "",
      notes: c.notes ?? "",
    };
    return EXPORT_COLUMNS.map(([k]) => safeCell(record[k]));
  });

  await logActivity(db, {
    actorId: user.id,
    action: "data.export",
    entityType: "content",
    summary: `Export ${rows.length} nội dung (${format.toUpperCase()})`,
  });

  const stamp = `${anchor.slice(0, 7)}${all ? "-all" : ""}`;
  if (format === "csv") {
    const Papa = (await import("papaparse")).default;
    const csv = "﻿" + Papa.unparse({ fields: EXPORT_COLUMNS.map(([, l]) => l), data });
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sgp-content-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "SGP Marketing Hub";
  const ws = wb.addWorksheet("Content Calendar", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow(EXPORT_COLUMNS.map(([, l]) => l));
  ws.getRow(1).font = { bold: true };
  for (const row of data) ws.addRow(row);
  ws.columns.forEach((col, i) => {
    col.width = ["caption", "designBrief", "motionBrief", "title", "hook"].includes(EXPORT_COLUMNS[i][0]) ? 48 : 16;
  });
  const buffer = await wb.xlsx.writeBuffer();
  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="sgp-content-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
