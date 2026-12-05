import { PillarBullets } from "@/components/shared/pillar-bullets";
import { Sparkline, TrendDelta } from "@/components/shared/sparkline";
import { SourceStamp } from "@/components/shared/source-stamp";
import Link from "next/link";
import { AlertTriangle, ArrowRight, BadgeCheck, CalendarClock, CheckCircle2, FileText, Hammer, Info } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { getDashboard } from "@/lib/data/dashboard";
import { getLookups } from "@/lib/data/lookups";
import { readFilters } from "@/lib/data/content";
import { addMonths, endOfMonth, formatDate, formatShortDate, monthLabel, startOfMonth, todayVN } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ColorDot } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { FilterBar } from "@/components/shared/filter-bar";
import { ApprovalBadge, ContentLink, PillarTag, StatusBadge, VerifyFlag } from "@/components/shared/content-bits";
import { cn } from "@/lib/utils";

const METRIC_LABELS: Record<string, string> = {
  views: "Views",
  viewers: "Viewers",
  reach: "Reach",
  impressions: "Impressions",
  engagement: "Engagement",
  link_clicks: "Link clicks",
  new_followers: "Follower mới",
  followers: "Followers",
  leads: "Leads",
  posts: "Số bài",
  reels: "Số Reel",
};

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const sp = await searchParams;
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : todayVN().slice(0, 7);
  const from = startOfMonth(`${month}-01`);
  const to = endOfMonth(from);
  const filters = { ...readFilters(sp), from, to };
  const [data, lookups] = await Promise.all([getDashboard(filters, user.id), getLookups()]);

  const pillarById = new Map(lookups.pillars.map((p) => [p.id, p]));
  const months = Array.from({ length: 10 }, (_, i) => addMonths(startOfMonth(todayVN()), i - 6).slice(0, 7));
  const kpi = (metric: string) => data.kpis.find((k) => k.metric === metric);

  return (
    <div>
      <PageHeader
        title={`Xin chào, ${user.name}`}
        description={`Tổng quan hoạt động Social Media — ${monthLabel(from)}. Hôm nay ${formatDate(data.today, true)}.`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/calendar">
              Mở Content Calendar <ArrowRight />
            </Link>
          </Button>
        }
      >
        <FilterBar
          filters={[
            { key: "month", label: "Kỳ", defaultValue: month, options: months.map((m) => ({ value: m, label: monthLabel(`${m}-01`) })) },
            { key: "platform", label: "Nền tảng", options: lookups.platforms.map((p) => ({ value: p.key, label: p.name })) },
            { key: "market", label: "Thị trường", options: lookups.markets.map((m) => ({ value: m.key, label: m.name })) },
            { key: "campaign", label: "Chiến dịch", options: lookups.campaigns.map((c) => ({ value: c.id, label: c.name })) },
          ]}
        />
      </PageHeader>

      {sp.denied ? (
        <Notice tone="warning" className="mb-4">
          Tài khoản của bạn không có quyền truy cập trang vừa mở.
        </Notice>
      ) : null}

      <section aria-label="Chỉ số nội dung" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={FileText} label="Tổng nội dung" value={data.counts.total} hint="Có ngày đăng trong kỳ" href={`/calendar?view=table&month=${month}`} />
        <StatTile icon={CheckCircle2} label="Đã đăng" value={data.counts.published} hint={kpi("posts") ? `KPI ${kpi("posts")!.target} bài (${kpi("posts")!.status === "approved" ? "đã chốt" : "đề xuất"})` : "Chưa đặt KPI"} tone="success" />
        <StatTile icon={Hammer} label="Đang sản xuất" value={data.counts.inProduction} hint="Planned → Revision" href="/production" />
        <StatTile icon={BadgeCheck} label="Chờ duyệt" value={data.counts.pendingApproval} hint="Approval Center" href="/approvals" tone={data.counts.pendingApproval ? "warning" : undefined} />
        <StatTile icon={AlertTriangle} label="Quá hạn" value={data.counts.overdue} hint="Toàn bộ, không giới hạn kỳ" tone={data.counts.overdue ? "danger" : undefined} />
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Lịch đăng 14 ngày tới"
            description="Nội dung chưa đăng có ngày đăng từ hôm nay"
            action={<Link href="/calendar?view=week" className="text-xs text-primary hover:underline">Xem tuần</Link>}
          />
          {data.upcoming.length === 0 ? (
            <EmptyState icon={CalendarClock} title="Chưa có nội dung nào được lên lịch" description="Lên lịch từ Content Calendar hoặc chuyển ý tưởng thành nội dung." />
          ) : (
            <ul className="divide-y">
              {data.upcoming.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <div className="w-16 shrink-0 text-xs">
                    <p className="font-medium">{formatShortDate(r.publishDate)}</p>
                    <p className="text-muted-foreground">{r.publishTime ?? "—"}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate"><ContentLink id={r.id} seq={r.seq} title={r.title} /></div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <PillarTag pillar={r.pillarId ? pillarById.get(r.pillarId) : null} />
                      <span className="text-[11px] text-muted-foreground">{r.format ?? "—"}</span>
                      <VerifyFlag note={r.verificationNote} />
                    </div>
                  </div>
                  <ApprovalBadge value={r.approvalStatus} />
                  <StatusBadge status={r.status} statuses={lookups.statuses} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Việc của tôi" description="Nội dung bạn phụ trách, chưa hoàn tất" />
          {data.mine.length === 0 ? (
            <EmptyState title="Không có việc tồn đọng" />
          ) : (
            <ul className="divide-y">
              {data.mine.map((r) => {
                const due = r.deadline ?? r.publishDate;
                const late = due && due < data.today;
                return (
                  <li key={r.id} className="px-4 py-2.5 text-sm">
                    <div className="truncate"><ContentLink id={r.id} seq={r.seq} title={r.title} /></div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <StatusBadge status={r.status} statuses={lookups.statuses} />
                      <span className={cn("text-[11px]", late ? "font-medium text-danger" : "text-muted-foreground")}>
                        {r.deadline ? "Deadline" : "Đăng"} {formatShortDate(due)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Content Pillar Distribution"
            description="Tỷ trọng thực tế (thanh) so với kế hoạch (vạch) — theo số nội dung có ngày đăng trong kỳ"
            action={<Link href="/strategy" className="text-xs text-primary hover:underline">Strategy</Link>}
          />
          <CardBody>
            {data.distribution.length === 0 ? (
              <EmptyState title="Chưa có Content Pillar" description="Tạo pillar trong Content Strategy để theo dõi tỷ trọng." />
            ) : (
              <PillarBullets rows={data.distribution} total={data.counts.total} unassigned={data.unassignedPillar} />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Trạng thái sản xuất" description="Phân bổ nội dung trong kỳ theo workflow" />
          <CardBody className="space-y-1.5">
            {data.byStatus.map((s) => (
              <div key={s.key} className="flex items-center gap-2 text-xs">
                <ColorDot color={s.color} />
                <span className="w-40 truncate text-muted-foreground">{s.label}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full" style={{ width: `${data.counts.total ? (s.count / data.counts.total) * 100 : 0}%`, backgroundColor: s.color }} />
                </div>
                <span className="w-6 text-right tabular-nums">{s.count}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Hiệu quả theo nền tảng"
            description="Chỉ hiển thị số liệu thật đã nhập kèm nguồn. Không có số liệu ước tính."
          />
          <CardBody>
            {data.channel.length === 0 && data.platformPerf.length === 0 ? (
              <EmptyState
                icon={Info}
                title="Chưa có số liệu cho kỳ này"
                description="Nhập số liệu từng bài trong Content Studio → tab Performance (ghi rõ nguồn). Module Social Analytics đầy đủ thuộc Phase 2."
              />
            ) : (
              <div className="space-y-4">
                {data.channel.length > 0 ? (
                  <div>
                    <p className="mb-2 flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
                      Cấp trang (channel)
                      {data.channelHistory.length > 0 && !data.channel.some((m) => data.channelHistory.filter((h) => h.platform === m.platform && h.metric === m.metric).length >= 2) ? (
                        <span className="text-[11px] font-normal">Xu hướng hiện khi có từ 2 kỳ số liệu</span>
                      ) : null}
                    </p>
                    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                      {data.channel.map((m) => {
                        const history = data.channelHistory.filter((h) => h.platform === m.platform && h.metric === m.metric && h.periodStart <= m.periodStart).slice(-6);
                        const prev = history.length > 1 ? Number(history[history.length - 2].value) : null;
                        const platform = lookups.platforms.find((p) => p.key === m.platform);
                        return (
                          <div key={m.id} className="rounded-md border px-3 py-2">
                            <p className="text-[11px] text-muted-foreground">{platform?.name} · {METRIC_LABELS[m.metric] ?? m.metric}</p>
                            <div className="flex items-end justify-between gap-2">
                              <p className="text-lg font-semibold tabular-nums">{Number(m.value).toLocaleString("vi-VN")}</p>
                              {history.length >= 2 ? <Sparkline
                                width={64}
                                height={22}
                                color={platform?.color}
                                label={`${platform?.name ?? m.platform} ${METRIC_LABELS[m.metric] ?? m.metric} theo kỳ`}
                                points={history.map((h) => ({ label: `${formatShortDate(h.periodStart)}–${formatShortDate(h.periodEnd)}`, value: Number(h.value) }))}
                              /> : null}
                            </div>
                            <p className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                              <span>{formatShortDate(m.periodStart)}–{formatShortDate(m.periodEnd)}</span>
                              {prev !== null ? <span>kỳ trước <TrendDelta current={Number(m.value)} previous={prev} className="text-[10px]" /></span> : null}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                {data.platformPerf.length > 0 ? (
                  <div className="overflow-x-auto">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Tổng từ số liệu từng bài (giá trị mới nhất mỗi bài)</p>
                    <table className="w-full text-xs">
                      <thead className="text-muted-foreground">
                        <tr className="border-b text-left">
                          <th className="py-1.5 font-medium">Nền tảng</th>
                          <th className="py-1.5 text-right font-medium">Bài có số liệu</th>
                          <th className="py-1.5 text-right font-medium">Views</th>
                          <th className="py-1.5 text-right font-medium">Reach</th>
                          <th className="py-1.5 text-right font-medium">Engagement</th>
                          <th className="py-1.5 text-right font-medium">Leads</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.platformPerf.map((p) => (
                          <tr key={p.platform} className="border-b last:border-0">
                            <td className="py-1.5">{lookups.platforms.find((x) => x.key === p.platform)?.name ?? p.platform}</td>
                            <td className="py-1.5 text-right tabular-nums">{p.posts}</td>
                            <td className="py-1.5 text-right tabular-nums">{p.views.toLocaleString("vi-VN")}</td>
                            <td className="py-1.5 text-right tabular-nums">{p.reach.toLocaleString("vi-VN")}</td>
                            <td className="py-1.5 text-right tabular-nums">{p.engagement.toLocaleString("vi-VN")}</td>
                            <td className="py-1.5 text-right tabular-nums">{p.leads.toLocaleString("vi-VN")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            )}
            <SourceStamp sources={data.stamp.sources} at={data.stamp.at} className="mt-3" />
            {data.kpis.length > 0 ? (
              <div className="mt-4 border-t pt-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">KPI {monthLabel(from)}</p>
                <div className="flex flex-wrap gap-2">
                  {data.kpis.map((k) => {
                    const actual = k.metric === "posts" ? data.publishedCount : k.metric === "reels" ? data.reelCount : null;
                    return (
                      <div key={k.id} className="rounded-md bg-surface-2 px-2.5 py-1.5 text-xs" title={k.note ?? undefined}>
                        <span className="text-muted-foreground">{METRIC_LABELS[k.metric] ?? k.metric}: </span>
                        {actual !== null ? <span className="font-semibold tabular-nums">{actual} / </span> : null}
                        <span className="tabular-nums">{Number(k.target).toLocaleString("vi-VN")}</span>
                        <span className="ml-1 text-[10px] text-muted-foreground">({k.status === "approved" ? "đã chốt" : "đề xuất"})</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Campaign đang hoạt động" description="Giao với kỳ đang xem" />
            {data.campaigns.length === 0 ? (
              <EmptyState title="Không có campaign trong kỳ" />
            ) : (
              <ul className="divide-y">
                {data.campaigns.map((c) => (
                  <li key={c.id} className="px-4 py-2.5 text-sm">
                    <p className="flex items-center gap-2 font-medium">
                      <ColorDot color={c.color} /> {c.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatDate(c.startDate)} – {formatDate(c.endDate)}
                    </p>
                    {c.keyMessage ? <p className="mt-1 line-clamp-2 text-xs">{c.keyMessage}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Top Performing Content" description="Theo engagement đã nhập" />
            {data.topContent.length === 0 ? (
              <EmptyState title="Chưa có số liệu từng bài" />
            ) : (
              <ol className="divide-y">
                {data.topContent.map((t, i) => (
                  <li key={`${t.contentId}-${t.platform}`} className="flex items-center gap-2 px-4 py-2 text-sm">
                    <span className="w-4 text-xs text-muted-foreground">{i + 1}</span>
                    <div className="min-w-0 flex-1 truncate">
                      <ContentLink id={t.item.id} seq={t.item.seq} title={t.item.title} />
                    </div>
                    <span className="text-xs tabular-nums">{Number(t.engagement ?? 0).toLocaleString("vi-VN")}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {data.overdue.length > 0 ? (
        <Card className="mt-4 border-danger/30">
          <CardHeader title="Nội dung quá hạn" description="Deadline đã qua mà chưa hoàn tất, hoặc ngày đăng đã qua mà chưa Published" />
          <ul className="divide-y">
            {data.overdue.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                <AlertTriangle className="size-4 shrink-0 text-danger" />
                <div className="min-w-0 flex-1 truncate"><ContentLink id={r.id} seq={r.seq} title={r.title} /></div>
                <span className="text-xs text-muted-foreground">
                  {r.deadline ? `Deadline ${formatShortDate(r.deadline)} · ` : ""}Đăng {formatShortDate(r.publishDate)}
                </span>
                <Avatar name={lookups.users.find((u) => u.id === r.assigneeId)?.name} />
                <StatusBadge status={r.status} statuses={lookups.statuses} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  href,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  hint?: string;
  href?: string;
  tone?: "success" | "warning" | "danger";
}) {
  const body = (
    <Card className={cn("h-full px-4 py-3 transition-colors", href && "hover:border-primary/40")}>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        {label}
        <Icon className={cn("size-4", tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : "")} />
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</p> : null}
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
