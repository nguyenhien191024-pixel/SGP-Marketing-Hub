import { asc, eq, ne, sql } from "drizzle-orm";
import { Layers } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { getDb, schema } from "@/lib/db";
import { getLookups } from "@/lib/data/lookups";
import { can } from "@/lib/rbac";
import { FUNNEL_STAGES } from "@/lib/constants";
import { formatShortDate } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, ColorDot } from "@/components/ui/badge";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { PillarBullets } from "@/components/shared/pillar-bullets";
import { AngleActions, NewAngleButton, NewPillarButton, ObjectiveButton, PillarEditButton } from "./strategy-client";

export const metadata = { title: "Content Strategy · SGP Marketing Hub" };

export default async function StrategyPage() {
  const user = await requireUser();
  const db = await getDb();
  const [objectives, pillars, angles, insights, counts, lookups] = await Promise.all([
    db.select().from(schema.objectives).orderBy(asc(schema.objectives.sortOrder)),
    db.select().from(schema.pillars).where(ne(schema.pillars.status, "archived")).orderBy(asc(schema.pillars.sortOrder), asc(schema.pillars.code)),
    db.select().from(schema.angles).orderBy(asc(schema.angles.sortOrder)),
    db.select().from(schema.insights),
    db
      .select({ pillarId: schema.contentItems.pillarId, angleId: schema.contentItems.angleId, n: sql<number>`count(*)::int` })
      .from(schema.contentItems)
      .where(eq(schema.contentItems.archived, false))
      .groupBy(schema.contentItems.pillarId, schema.contentItems.angleId),
    getLookups(),
  ]);
  const editable = can(user.role, "strategy.manage");
  const total = counts.reduce((s, c) => s + c.n, 0);
  const byPillar = (id: string) => counts.filter((c) => c.pillarId === id).reduce((s, c) => s + c.n, 0);
  const byAngle = (id: string) => counts.filter((c) => c.angleId === id).reduce((s, c) => s + c.n, 0);
  const shareSum = pillars.filter((p) => p.status === "active").reduce((s, p) => s + p.targetShare, 0);
  const lk = JSON.parse(JSON.stringify(lookups)) as typeof lookups;
  const objOptions = objectives.map((o) => ({ value: o.id, label: o.title }));
  const funnel = (k: string | null) => FUNNEL_STAGES.find((f) => f.key === k)?.label ?? "—";

  return (
    <div>
      <PageHeader
        title="Content Strategy"
        description="Objective → Content Pillar → Content Angle → Nội dung. Tỷ trọng kế hoạch (target share) so với thực tế được tính từ toàn bộ nội dung chưa lưu trữ."
        actions={editable ? <><ObjectiveButton /><NewPillarButton lookups={lk} objectives={objOptions} /></> : null}
      />
      {shareSum !== 100 && pillars.length ? (
        <Notice tone="warning" className="mb-4">Tổng tỷ trọng kế hoạch của các pillar đang hoạt động là {shareSum}% (nên bằng 100%).</Notice>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Tỷ trọng Pillar: kế hoạch vs thực tế" description="Thanh = thực tế, vạch đen = kế hoạch" />
          <CardBody>
            {pillars.length ? (
              <PillarBullets
                rows={pillars.map((p) => ({ id: p.id, label: p.code, name: p.name, color: p.color, target: p.targetShare, count: byPillar(p.id), actual: total ? Math.round((byPillar(p.id) / total) * 100) : 0 }))}
                total={total}
                unassigned={counts.filter((c) => !c.pillarId).reduce((s, c) => s + c.n, 0)}
              />
            ) : (
              <EmptyState icon={Layers} title="Chưa có pillar" />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Mục tiêu (Objectives)" />
          <div className="divide-y">
            {objectives.length === 0 ? <EmptyState title="Chưa có mục tiêu" /> : null}
            {objectives.map((o) => (
              <div key={o.id} className="flex items-start gap-2 px-4 py-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{o.title}</p>
                  {o.description ? <p className="mt-0.5 text-muted-foreground">{o.description}</p> : null}
                  <p className="mt-1 text-muted-foreground">
                    {o.kpi ? <>KPI: <span className="text-foreground">{o.kpi}</span></> : null}
                    {o.periodStart ? ` · ${formatShortDate(o.periodStart)}–${formatShortDate(o.periodEnd)}` : ""}
                  </p>
                </div>
                {editable ? <ObjectiveButton objective={JSON.parse(JSON.stringify(o))} /> : null}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <h2 className="mb-2 mt-6 text-sm font-semibold">Content Pillars & Angles</h2>
      <div className="space-y-4">
        {pillars.map((p) => {
          const pa = angles.filter((a) => a.pillarId === p.id);
          const objective = objectives.find((o) => o.id === p.objectiveId);
          return (
            <Card key={p.id} id={p.id} className="scroll-mt-20">
              <div className="flex flex-wrap items-start gap-3 border-b px-4 py-3" style={{ borderTop: `3px solid ${p.color}`, borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold" style={{ color: p.color }}>{p.code}</span>
                    <h3 className="text-base font-semibold">{p.name}</h3>
                    <Badge tone="brand">{p.targetShare}% kế hoạch</Badge>
                    <Badge tone="muted">{byPillar(p.id)} nội dung</Badge>
                    <Badge tone="muted">{funnel(p.funnelStage)}</Badge>
                    {p.status !== "active" ? <Badge tone="warning">{p.status}</Badge> : null}
                  </div>
                  {objective ? <p className="mt-1 text-xs text-muted-foreground">Phục vụ mục tiêu: {objective.title}</p> : null}
                </div>
                {editable ? <PillarEditButton pillar={JSON.parse(JSON.stringify(p))} lookups={lk} objectives={objOptions} /> : null}
              </div>
              <dl className="grid gap-x-6 gap-y-3 px-4 py-3 text-xs md:grid-cols-2 xl:grid-cols-3">
                {[
                  ["Strategic Objective", p.strategicObjective],
                  ["Target Audience", p.targetAudience],
                  ["Customer Insight", p.customerInsight],
                  ["Key Message", p.keyMessage],
                  ["Touchpoint", p.touchpoint],
                  ["Desired Action", p.desiredAction],
                  ["KPI", p.kpi],
                  ["Nền tảng", p.platforms.map((k) => lookups.platforms.find((x) => x.key === k)?.name ?? k).join(", ")],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="font-medium text-muted-foreground">{k}</dt>
                    <dd className="mt-0.5 whitespace-pre-line">{v || <span className="text-muted-foreground/60">—</span>}</dd>
                  </div>
                ))}
              </dl>
              <div className="border-t">
                <div className="flex items-center justify-between px-4 py-2">
                  <h4 className="text-xs font-semibold">Content Angles ({pa.length})</h4>
                  {editable ? <NewAngleButton pillarId={p.id} /> : null}
                </div>
                {pa.length ? (
                  <div className="scroll-thin overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-surface-2/60 text-left text-muted-foreground">
                        <tr>
                          <th className="px-4 py-1.5 font-medium">Angle</th>
                          <th className="px-3 py-1.5 font-medium">Chủ đề gợi ý</th>
                          <th className="px-3 py-1.5 font-medium">Format</th>
                          <th className="px-3 py-1.5 font-medium">Thị trường</th>
                          <th className="px-3 py-1.5 font-medium">CTA</th>
                          <th className="px-3 py-1.5 text-right font-medium">Nội dung</th>
                          {editable ? <th className="w-16" /> : null}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {pa.map((a) => (
                          <tr key={a.id} className={a.status !== "active" ? "opacity-60" : ""}>
                            <td className="px-4 py-2 font-medium">{a.code ? <span className="mr-1 font-mono text-muted-foreground">{a.code}</span> : null}{a.name}</td>
                            <td className="max-w-xs px-3 py-2 text-muted-foreground">{a.suggestedTopic ?? "—"}</td>
                            <td className="px-3 py-2">{a.preferredFormat ?? "—"}</td>
                            <td className="px-3 py-2">{a.market ?? "—"}</td>
                            <td className="max-w-xs px-3 py-2">{a.cta ?? "—"}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{byAngle(a.id)}</td>
                            {editable ? <td className="px-2 py-1 text-right"><AngleActions angle={JSON.parse(JSON.stringify(a))} /></td> : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="px-4 pb-3 text-xs text-muted-foreground">Chưa có angle.</p>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="mt-6">
        <CardHeader title="Customer Insights" description="“Giả thuyết” cần được kiểm chứng bằng dữ liệu inbox/khảo sát trước khi dùng làm luận điểm chính." />
        <div className="divide-y">
          {insights.length === 0 ? <EmptyState title="Chưa có insight" /> : null}
          {insights.map((i) => (
            <div key={i.id} className="grid gap-2 px-4 py-3 text-xs md:grid-cols-[8rem_1fr]">
              <div className="flex flex-col items-start gap-1">
                <Badge tone={i.evidence === "fact" ? "success" : "warning"}>{i.evidence === "fact" ? "Đã kiểm chứng" : "Giả thuyết"}</Badge>
                {i.segment ? <span className="text-muted-foreground">{i.segment}</span> : null}
              </div>
              <div>
                <p className="text-sm">{i.statement}</p>
                <p className="mt-1 text-muted-foreground">
                  {[i.painPoint && `Pain point: ${i.painPoint}`, i.barrier && `Barrier: ${i.barrier}`, i.trigger && `Trigger: ${i.trigger}`].filter(Boolean).join(" · ")}
                </p>
                {i.source ? <p className="mt-1 text-muted-foreground">Nguồn: {i.source}</p> : null}
              </div>
            </div>
          ))}
        </div>
      </Card>
      <p className="mt-3 flex items-center gap-1 text-[11px] text-muted-foreground"><ColorDot color="var(--muted-foreground)" /> Insight, pillar và angle là dữ liệu chiến lược nội bộ — không hiển thị công khai.</p>
    </div>
  );
}
