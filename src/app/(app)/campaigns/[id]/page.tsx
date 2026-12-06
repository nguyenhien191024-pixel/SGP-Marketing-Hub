import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, FileText } from "lucide-react";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { can } from "@/lib/rbac";
import { getLookups } from "@/lib/data/lookups";
import { getCampaign } from "@/lib/data/campaigns";
import { FUNNEL_STAGES } from "@/lib/constants";
import { formatDate, formatShortDate, todayVN } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, ColorDot } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { ContentLink, PillarTag, StatusBadge } from "@/components/shared/content-bits";
import { SourceStamp } from "@/components/shared/source-stamp";
import { CampaignStatusBadge } from "../campaign-bits";
import { DeleteCampaignButton, EditCampaignButton } from "../campaign-client";

const fmt = (n: number) => n.toLocaleString("vi-VN");
const pct = (r: number | null) => (r === null ? "—" : `${(r * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`);

function BriefRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={value ? "mt-0.5 whitespace-pre-line text-sm" : "mt-0.5 text-sm text-muted-foreground"}>{value || "Chưa điền"}</dd>
    </div>
  );
}

export default async function CampaignPage({ params }: PageProps<"/campaigns/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [data, lookups] = await Promise.all([getCampaign(id), getLookups()]);
  if (!data) notFound();
  const { campaign: c, rows, totals, rate, perItem, stamp } = data;
  const editable = can(user.role, "strategy.manage");
  const markets = lookups.markets.map((m) => ({ key: m.key, name: m.name }));
  const marketName = (k: string) => lookups.markets.find((m) => m.key === k)?.name ?? k;
  const pillarOf = (pid: string | null) => lookups.pillars.find((p) => p.id === pid) ?? null;
  const platformName = (k: string) => lookups.platforms.find((p) => p.key === k)?.name ?? k;

  const funnel = [...FUNNEL_STAGES.map((f) => ({ key: f.key as string, label: f.label as string })), { key: "", label: "Chưa gắn" }].map((f) => ({
    ...f,
    count: rows.filter((r) => (r.funnelStage ?? "") === f.key).length,
  }));
  const pillarMix = lookups.pillars
    .map((p) => ({ ...p, count: rows.filter((r) => r.pillarId === p.id).length }))
    .filter((p) => p.count > 0);
  const unscheduled = rows.filter((r) => !r.publishDate).length;
  const sorted = [...rows].sort((a, b) => (a.publishDate ?? "9999").localeCompare(b.publishDate ?? "9999"));

  return (
    <div>
      <Link href="/campaigns" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> Campaigns
      </Link>
      <PageHeader
        title={c.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <ColorDot color={c.color} />
            <CampaignStatusBadge status={c.status} />
            <span>
              {c.startDate ? formatDate(c.startDate) : "?"} → {c.endDate ? formatDate(c.endDate) : "?"}
            </span>
            {c.markets.map((m) => (
              <Badge key={m} tone="muted">{marketName(m)}</Badge>
            ))}
          </span>
        }
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link href={`/calendar?view=table&campaign=${c.id}`}><CalendarDays /> Xem trên Calendar</Link>
            </Button>
            {editable ? <EditCampaignButton campaign={c} markets={markets} /> : null}
            {editable ? <DeleteCampaignButton id={c.id} name={c.name} count={rows.length} /> : null}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Brief campaign" />
          <CardBody>
            <dl className="grid gap-4 md:grid-cols-2">
              <BriefRow label="Objective" value={c.objective} />
              <BriefRow label="Target audience" value={c.targetAudience} />
              <div className="md:col-span-2"><BriefRow label="Big idea" value={c.bigIdea} /></div>
              <div className="md:col-span-2"><BriefRow label="Key message" value={c.keyMessage} /></div>
              <BriefRow label="KPI" value={c.kpi} />
              <BriefRow label="Ghi chú ngân sách" value={c.budgetNote} />
            </dl>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Kế hoạch nội dung" description={`${rows.length} nội dung · ${data.published} đã đăng${unscheduled ? ` · ${unscheduled} chưa có ngày` : ""}`} />
            <CardBody className="space-y-3 text-sm">
              <div>
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Theo funnel stage</p>
                <ul className="space-y-1">
                  {funnel.filter((f) => f.count > 0 || f.key !== "").map((f) => (
                    <li key={f.key || "none"} className="flex justify-between tabular-nums">
                      <span className={f.key ? "" : "text-muted-foreground"}>{f.label}</span>
                      <span>{f.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {pillarMix.length ? (
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Theo pillar</p>
                  <ul className="space-y-1">
                    {pillarMix.map((p) => (
                      <li key={p.id} className="flex justify-between tabular-nums">
                        <span className="inline-flex items-center gap-1.5"><ColorDot color={p.color} />{p.code}. {p.name}</span>
                        <span>{p.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Kết quả đã ghi nhận" description="Lần đo mới nhất của mỗi bài × nền tảng" />
            <CardBody>
              {totals.posts === 0 ? (
                <p className="text-xs text-muted-foreground">Chưa có số liệu. Nhập trong Content Studio → tab Hiệu quả, hoặc import CSV ở Social Analytics.</p>
              ) : (
                <dl className="grid grid-cols-2 gap-3 tabular-nums">
                  {[
                    ["Bài có số liệu", fmt(totals.posts)],
                    ["Views", fmt(totals.views)],
                    ["Engagement", fmt(totals.engagement)],
                    ["Engagement / Views", pct(rate)],
                    ["Link clicks", fmt(totals.linkClicks)],
                    ["Leads", fmt(totals.leads)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[11px] text-muted-foreground">{k}</dt>
                      <dd className="text-base font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <SourceStamp className="mt-3" sources={stamp.sources} at={stamp.at} />
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader title="Timeline nội dung" description="Sắp theo ngày đăng. Gắn nội dung vào campaign trong Content Studio → Kế hoạch." />
        {sorted.length === 0 ? (
          <EmptyState icon={FileText} title="Chưa có nội dung nào gắn campaign này" description="Mở một nội dung trong Content Studio và chọn campaign ở mục Kế hoạch." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Ngày đăng</th>
                  <th className="px-2 py-2 font-medium">Nội dung</th>
                  <th className="px-2 py-2 font-medium">Pillar</th>
                  <th className="px-2 py-2 font-medium">Funnel</th>
                  <th className="px-2 py-2 font-medium">Nền tảng</th>
                  <th className="px-2 py-2 font-medium">Trạng thái</th>
                  <th className="px-2 py-2 text-right font-medium">Views</th>
                  <th className="px-4 py-2 text-right font-medium">Eng./Views</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => {
                  const m = perItem[r.id];
                  return (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="whitespace-nowrap px-4 py-2 tabular-nums text-muted-foreground">{r.publishDate ? formatShortDate(r.publishDate) : "—"}</td>
                      <td className="max-w-80 px-2 py-2"><ContentLink id={r.id} seq={r.seq} title={r.title} /></td>
                      <td className="px-2 py-2"><PillarTag pillar={pillarOf(r.pillarId)} /></td>
                      <td className="px-2 py-2 text-xs text-muted-foreground">{FUNNEL_STAGES.find((f) => f.key === r.funnelStage)?.label ?? "—"}</td>
                      <td className="px-2 py-2 text-xs text-muted-foreground">{r.platforms.map(platformName).join(", ") || "—"}</td>
                      <td className="px-2 py-2"><StatusBadge status={r.status} statuses={lookups.statuses} /></td>
                      <td className="px-2 py-2 text-right tabular-nums">{m ? fmt(m.views) : "—"}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{m ? pct(m.rate) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {c.endDate && c.status === "active" && c.endDate < todayVN() ? (
        <Notice tone="warning" className="mt-4">Campaign đã qua ngày kết thúc nhưng vẫn ở trạng thái Đang chạy. Cập nhật trạng thái khi đã tổng kết.</Notice>
      ) : null}
    </div>
  );
}
