import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { can } from "@/lib/rbac";
import { getLookups } from "@/lib/data/lookups";
import { getAnalytics, type Dimension } from "@/lib/data/analytics";
import { METRIC_LABELS, monthValue } from "@/lib/metrics";
import { FUNNEL_STAGES } from "@/lib/constants";
import { addMonths, endOfMonth, formatDateTime, formatShortDate, monthLabel, startOfMonth, todayVN } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, ColorDot } from "@/components/ui/badge";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { FilterBar } from "@/components/shared/filter-bar";
import { ContentLink } from "@/components/shared/content-bits";
import { SourceStamp } from "@/components/shared/source-stamp";
import { Sparkline, TrendDelta } from "@/components/shared/sparkline";
import {
  ChannelMetricButton,
  DeleteChannelMetricButton,
  DeleteContentMetricButton,
  DeleteKpiButton,
  ImportMetricsForm,
  KpiButton,
  SyncMetaButton,
} from "./analytics-client";
import { lastMetaSync, metaConfigured } from "@/server/meta-sync";

export const metadata = { title: "Social Analytics · SGP Marketing Hub" };
// Manual Facebook sync runs inside a server action on this page.
export const maxDuration = 60;

const DIMENSIONS: { value: Dimension; label: string }[] = [
  { value: "pillar", label: "Pillar" },
  { value: "format", label: "Format" },
  { value: "funnel", label: "Funnel stage" },
  { value: "platform", label: "Nền tảng" },
  { value: "campaign", label: "Campaign" },
];

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("vi-VN"));
const pct = (r: number | null) => (r === null ? "—" : `${(r * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`);

function Stat({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString("vi-VN")}</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
    </Card>
  );
}

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const user = await requireUser();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const month = /^\d{4}-\d{2}$/.test(str("month")) ? str("month") : todayVN().slice(0, 7);
  const by = (DIMENSIONS.find((d) => d.value === str("by"))?.value ?? "pillar") as Dimension;
  const lookups = await getLookups();
  const platform = lookups.platforms.some((p) => p.key === str("platform")) ? str("platform") : undefined;
  const [data, metaLast] = await Promise.all([getAnalytics({ month, platform, by }), lastMetaSync()]);
  const metaOn = metaConfigured();

  const canMetrics = can(user.role, "metrics.edit");
  const canKpi = can(user.role, "strategy.manage");
  const platforms = lookups.platforms.filter((p) => p.active).map((p) => ({ key: p.key, name: p.name }));
  const platformName = (k: string) => lookups.platforms.find((p) => p.key === k)?.name ?? k;
  const metricName = (m: string) => METRIC_LABELS[m] ?? m;
  const months = Array.from({ length: 13 }, (_, i) => addMonths(startOfMonth(todayVN()), i - 9).slice(0, 7)).map((m) => ({ value: m, label: monthLabel(`${m}-01`) }));
  const today = todayVN();
  const defaultEnd = today >= data.from && today <= data.to ? today : data.to;

  const groupLabel = (key: string) => {
    if (!key) return <span className="text-muted-foreground">Chưa gắn</span>;
    if (by === "pillar") {
      const p = lookups.pillars.find((x) => x.id === key);
      return p ? <span className="inline-flex items-center gap-1.5"><ColorDot color={p.color} />{p.code}. {p.name}</span> : key;
    }
    if (by === "campaign") {
      const c = lookups.campaigns.find((x) => x.id === key);
      return c ? <Link className="hover:underline" href={`/campaigns/${c.id}`}>{c.name}</Link> : key;
    }
    if (by === "funnel") return FUNNEL_STAGES.find((f) => f.key === key)?.label ?? key;
    if (by === "platform") return platformName(key);
    return key;
  };

  // 12-month history per platform × metric, one value per month (latest record inside that month).
  const historyMonths = Array.from({ length: 12 }, (_, i) => addMonths(data.from, i - 11));
  const seriesFor = (p: string, m: string) =>
    historyMonths.map((start) => ({ label: monthLabel(start), value: monthValue(data.history, p, m, start, endOfMonth(start))?.value ?? null }));
  const seenPairs = new Set<string>();

  return (
    <div>
      <PageHeader
        title="Social Analytics"
        description={`Kết quả ${monthLabel(data.from)} từ số liệu đã nhập có nguồn. So sánh để đặt giả thuyết cho tháng sau — không kết luận nhân quả từ tương quan.`}
        actions={canMetrics ? <ChannelMetricButton platforms={platforms} defaults={{ periodStart: data.from, periodEnd: defaultEnd, platform }} /> : null}
      >
        <FilterBar
          filters={[
            { key: "month", label: "Kỳ", defaultValue: month, options: months },
            { key: "platform", label: "Nền tảng", options: platforms.map((p) => ({ value: p.key, label: p.name })) },
            { key: "by", label: "Phân tích theo", defaultValue: by, options: DIMENSIONS },
          ]}
        />
        <SourceStamp sources={data.stamp.sources} at={data.stamp.at} />
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Nội dung trong kỳ" value={data.counts.planned} hint="Có ngày đăng trong tháng" />
        <Stat label="Đã đăng" value={data.counts.published} hint="Trạng thái Published / Tracking" />
        <Stat label="Có số liệu" value={data.counts.measured} hint="Bài đã đăng có ít nhất 1 lần đo" />
        <Stat label="Thiếu số liệu" value={data.counts.missing} hint="Bài đã đăng chưa nhập số" />
      </div>

      <MetaCard configured={metaOn} last={metaLast} canSync={canMetrics} metricName={metricName} />

      {/* KPI */}
      <Card className="mt-4">
        <CardHeader
          title={`KPI ${monthLabel(data.from)}`}
          description="Thực tế lấy từ số liệu kênh đã nhập (bản ghi mới nhất trong tháng) hoặc đếm từ Content Calendar. Tiến độ tuyến tính chỉ là mốc tham chiếu."
          action={canKpi ? <KpiButton platforms={platforms} months={months} period={month} /> : null}
        />
        {data.kpiRows.length === 0 ? (
          <CardBody><p className="text-xs text-muted-foreground">Chưa có KPI cho kỳ này.{canKpi ? " Thêm KPI kèm cơ sở đặt mục tiêu để người duyệt kiểm tra." : ""}</p></CardBody>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[54rem] text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Chỉ số</th>
                  <th className="px-2 py-2 text-right font-medium">Mục tiêu</th>
                  <th className="px-2 py-2 text-right font-medium">Thực tế</th>
                  <th className="px-2 py-2 text-right font-medium">% mục tiêu</th>
                  <th className="px-2 py-2 text-right font-medium">Mốc tuyến tính hôm nay</th>
                  <th className="px-2 py-2 font-medium">Cơ sở số liệu</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {data.kpiRows.map((k) => (
                  <tr key={k.id} className="border-b last:border-0">
                    <td className="px-4 py-2">
                      <span className="font-medium">{platformName(k.platform)} · {metricName(k.metric)}</span>{" "}
                      <Badge tone={k.status === "approved" ? "success" : "warning"}>{k.status === "approved" ? "Đã duyệt" : "Đề xuất"}</Badge>
                      {k.note ? <p className="text-[11px] text-muted-foreground">{k.note}</p> : null}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt(k.target)}</td>
                    <td className="px-2 py-2 text-right tabular-nums font-medium">{k.actual === null ? <span className="text-muted-foreground">Chưa có số</span> : fmt(k.actual)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {k.pct === null ? "—" : `${k.pct}%`}
                      {k.pct !== null && k.pct >= 100 ? <span className="ml-1 text-success">✓ Đạt</span> : null}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">{fmt(k.pace)}</td>
                    <td className="max-w-72 px-2 py-2 text-[11px] text-muted-foreground">{k.basis || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-1 text-right">
                      {canKpi ? (
                        <>
                          <KpiButton platforms={platforms} months={months} period={month} record={{ id: k.id, platform: k.platform, period: k.period, metric: k.metric, target: k.target, status: k.status, note: k.note }} />
                          <DeleteKpiButton id={k.id} label={`${platformName(k.platform)} · ${metricName(k.metric)} = ${fmt(k.target)} (${k.period})`} />
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Channel metrics */}
      <Card className="mt-4">
        <CardHeader title="Số liệu cấp kênh (Page / tài khoản)" description="Nhập từ Meta Business Suite, TikTok Studio… Mỗi dòng là một lần lấy số cho một kỳ. Xu hướng 12 tháng dùng bản ghi mới nhất của mỗi tháng." />
        {data.channel.length === 0 ? (
          <CardBody><p className="text-xs text-muted-foreground">Chưa có số liệu kênh trong kỳ này.</p></CardBody>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Chỉ số</th>
                  <th className="px-2 py-2 font-medium">Kỳ</th>
                  <th className="px-2 py-2 text-right font-medium">Giá trị</th>
                  <th className="px-2 py-2 font-medium">12 tháng</th>
                  <th className="px-2 py-2 font-medium">So với tháng trước</th>
                  <th className="px-2 py-2 font-medium">Nguồn</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {data.channel.map((c) => {
                  const pair = `${c.platform}|${c.metric}`;
                  const first = !seenPairs.has(pair);
                  seenPairs.add(pair);
                  const series = first ? seriesFor(c.platform, c.metric) : [];
                  const prev = series.at(-2)?.value ?? null;
                  const value = Number(c.value);
                  return (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="px-4 py-2 font-medium">{platformName(c.platform)} · {metricName(c.metric)}</td>
                      <td className="whitespace-nowrap px-2 py-2 tabular-nums text-muted-foreground">{formatShortDate(c.periodStart)} → {formatShortDate(c.periodEnd)}</td>
                      <td className="px-2 py-2 text-right tabular-nums font-medium">{fmt(value)}</td>
                      <td className="px-2 py-2">{first ? <Sparkline points={series} label={`${platformName(c.platform)} ${metricName(c.metric)} theo tháng`} /> : null}</td>
                      <td className="px-2 py-2">{first ? <TrendDelta current={series.at(-1)?.value ?? value} previous={prev} /> : null}</td>
                      <td className="max-w-64 px-2 py-2 text-[11px] text-muted-foreground">{c.source}{c.note ? ` · ${c.note}` : ""}</td>
                      <td className="whitespace-nowrap px-4 py-1 text-right">
                        {canMetrics ? (
                          <>
                            <ChannelMetricButton platforms={platforms} record={{ id: c.id, platform: c.platform, metric: c.metric, periodStart: c.periodStart, periodEnd: c.periodEnd, value, source: c.source, note: c.note }} />
                            <DeleteChannelMetricButton id={c.id} label={`${platformName(c.platform)} · ${metricName(c.metric)} = ${fmt(value)} (${c.periodStart} → ${c.periodEnd})`} />
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Breakdown */}
      <Card className="mt-4">
        <CardHeader
          title={`Hiệu quả nội dung theo ${DIMENSIONS.find((d) => d.value === by)?.label.toLowerCase()}`}
          description="Lần đo mới nhất của mỗi bài × nền tảng, chỉ bài đã đăng trong kỳ. Engagement / Views chỉ tính trên các lần đo có cả hai số."
        />
        {data.breakdown.length === 0 ? (
          <EmptyState icon={BarChart3} title="Chưa có số liệu nội dung trong kỳ" description="Nhập số liệu từng bài trong Content Studio → tab Hiệu quả, hoặc import CSV bên dưới." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] text-sm">
                <thead>
                  <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Nhóm</th>
                    <th className="px-2 py-2 text-right font-medium">Bài có số</th>
                    <th className="px-2 py-2 text-right font-medium">Views</th>
                    <th className="px-2 py-2 text-right font-medium">Engagement</th>
                    <th className="px-2 py-2 text-right font-medium">Eng. / Views</th>
                    <th className="px-2 py-2 text-right font-medium">Link clicks</th>
                    <th className="px-4 py-2 text-right font-medium">Leads</th>
                  </tr>
                </thead>
                <tbody>
                  {data.breakdown.map((g) => (
                    <tr key={g.key || "none"} className="border-b last:border-0">
                      <td className="px-4 py-2">{groupLabel(g.key)}{g.posts < 3 ? <span className="ml-1.5 text-[11px] text-muted-foreground">(ít bài, dễ nhiễu)</span> : null}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{g.posts}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{fmt(g.views)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{fmt(g.engagement)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{pct(g.rate)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{fmt(g.linkClicks)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmt(g.leads)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Notice tone="info" className="m-4">
              Đọc bảng như giả thuyết: nhóm có Eng./Views cao hơn <i>có thể</i> do chủ đề, format, giờ đăng hoặc boost. Kiểm chứng bằng cách thử lại có kiểm soát ở tháng sau trước khi đổi tỷ trọng pillar.
            </Notice>
          </>
        )}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {[
          { title: "Engagement / Views cao nhất", rows: data.top },
          { title: "Engagement / Views thấp nhất", rows: data.bottom },
        ].map((block) => (
          <Card key={block.title}>
            <CardHeader title={block.title} description="Chỉ bài có từ 100 views trở lên để tránh tỷ lệ ảo." />
            <CardBody className="p-0">
              {block.rows.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">Chưa đủ dữ liệu.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {block.rows.map((x) => (
                    <li key={x.item.id} className="flex items-center justify-between gap-3 px-4 py-2">
                      <div className="min-w-0"><ContentLink id={x.item.id} seq={x.item.seq} title={x.item.title} /></div>
                      <span className="shrink-0 tabular-nums text-xs text-muted-foreground">{fmt(x.totals.views)} views · <b className="text-foreground">{pct(x.rate)}</b></span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        ))}
      </div>

      {data.missing.length ? (
        <Card className="mt-4">
          <CardHeader title="Bài đã đăng chưa có số liệu" description={`${data.counts.missing} bài · nhập số để báo cáo tháng đầy đủ`} />
          <ul className="divide-y text-sm">
            {data.missing.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2">
                <div className="min-w-0"><ContentLink id={r.id} seq={r.seq} title={r.title} /></div>
                <span className="shrink-0 text-xs text-muted-foreground">{r.publishDate ? formatShortDate(r.publishDate) : ""} · {r.platforms.map(platformName).join(", ")}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {canMetrics ? (
        <Card className="mt-4">
          <CardHeader
            title="Nhập số liệu nội dung từ file"
            description="CSV hoặc Excel. Mỗi dòng là một bài: cột Content ID (SGP-0001) hoặc Published URL, cộng các cột số liệu. Dòng thiếu nguồn hoặc số không hợp lệ sẽ bị bỏ qua và báo lại."
          />
          <CardBody>
            <ImportMetricsForm platforms={platforms} defaultDate={defaultEnd} />
          </CardBody>
        </Card>
      ) : null}

      {data.recent.length ? (
        <Card className="mt-4">
          <CardHeader title="Lần đo gần đây (bài trong kỳ)" description="Dùng để kiểm tra và xoá dòng nhập sai." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Nội dung</th>
                  <th className="px-2 py-2 font-medium">Nền tảng</th>
                  <th className="px-2 py-2 font-medium">Ngày đo</th>
                  <th className="px-2 py-2 text-right font-medium">Views</th>
                  <th className="px-2 py-2 text-right font-medium">Engagement</th>
                  <th className="px-2 py-2 font-medium">Nguồn</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {data.recent.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="max-w-72 px-4 py-2">{m.item ? <ContentLink id={m.item.id} seq={m.item.seq} title={m.item.title} /> : "—"}</td>
                    <td className="px-2 py-2 text-xs">{platformName(m.platform)}</td>
                    <td className="px-2 py-2 tabular-nums text-xs">{formatShortDate(m.capturedAt)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt(m.views)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt(m.engagement)}</td>
                    <td className="max-w-56 truncate px-2 py-2 text-[11px] text-muted-foreground" title={m.source}>{m.source}</td>
                    <td className="px-4 py-1 text-right">
                      {canMetrics ? <DeleteContentMetricButton id={m.id} label={`${platformName(m.platform)} · ${m.capturedAt} · ${m.source}`} /> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

    </div>
  );
}

function MetaCard({
  configured,
  last,
  canSync,
  metricName,
}: {
  configured: boolean;
  last: Awaited<ReturnType<typeof lastMetaSync>>;
  canSync: boolean;
  metricName: (m: string) => string;
}) {
  const r = last?.report;
  return (
    <Card className="mt-4">
      <CardHeader
        title="Kết nối Facebook Page"
        description="Chỉ đọc số liệu qua Meta Graph API, tự động 1 lần/ngày (khoảng 7h sáng). Không đăng bài, không chạm quảng cáo."
        action={
          <div className="flex items-center gap-2">
            <Badge tone={!configured ? "muted" : r?.ok ? "success" : r ? "danger" : "info"}>
              {!configured ? "Chưa kết nối" : r?.ok ? "Đang hoạt động" : r ? "Lần gần nhất lỗi" : "Đã cấu hình"}
            </Badge>
            {configured && canSync ? <SyncMetaButton /> : null}
          </div>
        }
      />
      <CardBody className="space-y-2 text-sm">
        {!configured ? (
          <p className="text-xs text-muted-foreground">
            Cần khai báo <code>META_PAGE_TOKEN</code> và <code>CRON_SECRET</code> trong Environment Variables của Vercel (không dán token vào Hub hay gửi qua chat). Trong lúc chưa kết nối, vẫn nhập tay hoặc import CSV như bình thường.
          </p>
        ) : !last ? (
          <p className="text-xs text-muted-foreground">Chưa đồng bộ lần nào. Bấm “Đồng bộ ngay” để kiểm tra kết nối.</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Lần gần nhất: {formatDateTime(last.at)} ({r?.trigger === "cron" ? "tự động" : "thủ công"})
              {r?.page ? <> · Page: <span className="text-foreground">{r.page.name}</span></> : null}
              {r?.window ? <> · Kỳ {formatShortDate(r.window.from)} → {formatShortDate(r.window.to)}</> : null}
            </p>
            {r?.ok ? (
              <>
                <p className="text-xs">
                  {r.channel.map((c) => `${metricName(c.metric)}: ${c.value.toLocaleString("vi-VN")}`).join(" · ") || "Không có chỉ số Page"}
                  {" · "}Bài: {r.posts.stored}/{r.posts.scanned} khớp nội dung trong Hub
                </p>
                {r.unavailable.length ? (
                  <p className="text-xs text-muted-foreground">Meta không trả: {r.unavailable.map(metricName).join(", ")} — nhập tay nếu cần.</p>
                ) : null}
                {r.unmatched.length ? (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-muted-foreground">
                      {r.unmatched.length} bài trên Page chưa khớp nội dung nào — dán link bài vào ô Published URL trong Content Studio
                    </summary>
                    <ul className="mt-1 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5">
                      {r.unmatched.map((u) => (
                        <li key={u.permalink}>
                          {formatShortDate(u.created)} ·{" "}
                          {u.permalink.startsWith("https://") ? (
                            <a className="text-primary hover:underline" href={u.permalink} target="_blank" rel="noreferrer">{u.permalink}</a>
                          ) : (
                            u.permalink
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </>
            ) : (
              <Notice tone="danger">{r?.error ?? "Đồng bộ thất bại."}</Notice>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
