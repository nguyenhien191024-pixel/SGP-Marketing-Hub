import Link from "next/link";
import { Flag } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { can } from "@/lib/rbac";
import { getLookups } from "@/lib/data/lookups";
import { listCampaigns } from "@/lib/data/campaigns";
import { CAMPAIGN_STATUSES } from "@/lib/metrics";
import { formatDate, todayVN } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/feedback";
import { CountTabs } from "@/components/shared/count-tabs";
import { NewCampaignButton } from "./campaign-client";
import { CampaignStatusBadge } from "./campaign-bits";

export const metadata = { title: "Campaigns · SGP Marketing Hub" };

export default async function CampaignsPage({ searchParams }: PageProps<"/campaigns">) {
  const user = await requireUser();
  const sp = await searchParams;
  const tab = typeof sp.status === "string" ? sp.status : "current";
  const [all, lookups] = await Promise.all([listCampaigns(), getLookups()]);
  const editable = can(user.role, "strategy.manage");
  const today = todayVN();

  const TABS = [
    { key: "current", label: "Đang theo dõi", hint: "Kế hoạch, đang chạy, tạm dừng", test: (s: string) => ["planned", "active", "paused"].includes(s) },
    { key: "active", label: CAMPAIGN_STATUSES.active, hint: "Đang chạy", test: (s: string) => s === "active" },
    { key: "done", label: CAMPAIGN_STATUSES.done, hint: "Đã kết thúc", test: (s: string) => s === "done" },
    { key: "all", label: "Tất cả", hint: "Mọi trạng thái", test: () => true },
  ];
  const active = TABS.find((t) => t.key === tab) ?? TABS[0];
  const rows = all.filter((c) => active.test(c.status));
  const markets = lookups.markets.map((m) => ({ key: m.key, name: m.name }));
  const marketName = (k: string) => lookups.markets.find((m) => m.key === k)?.name ?? k;

  return (
    <div>
      <PageHeader
        title="Campaigns"
        description="Brief campaign (objective, big idea, key message, KPI) và toàn bộ nội dung gắn với campaign. Ngân sách chỉ là ghi chú — hệ thống không chạy quảng cáo."
        actions={editable ? <NewCampaignButton markets={markets} /> : null}
      >
        <CountTabs param="status" defaultKey="current" tabs={TABS.map((t) => ({ key: t.key, label: t.label, hint: t.hint, count: all.filter((c) => t.test(c.status)).length }))} />
      </PageHeader>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Flag}
            title="Chưa có campaign trong mục này"
            description="Tạo campaign cho các đợt Tết, Noel, mùa cao điểm gửi hàng… rồi gắn nội dung vào campaign trong Content Studio."
            action={editable ? <NewCampaignButton markets={markets} /> : null}
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const ended = c.endDate && c.endDate < today && c.status !== "done";
            return (
              <Link key={c.id} href={`/campaigns/${c.id}`} className="group">
                <Card className="h-full overflow-hidden transition-shadow group-hover:shadow-md">
                  <div className="h-1" style={{ background: c.color }} aria-hidden />
                  <div className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm font-semibold group-hover:text-primary">{c.name}</h2>
                      <CampaignStatusBadge status={c.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {c.startDate ? formatDate(c.startDate) : "Chưa có ngày bắt đầu"} → {c.endDate ? formatDate(c.endDate) : "chưa có ngày kết thúc"}
                      {ended ? <span className="ml-1 text-warning">· đã qua ngày kết thúc</span> : null}
                    </p>
                    {c.objective ? <p className="line-clamp-2 text-xs">{c.objective}</p> : <p className="text-xs text-muted-foreground">Chưa có objective</p>}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {c.markets.map((m) => (
                        <Badge key={m} tone="muted">{marketName(m)}</Badge>
                      ))}
                    </div>
                    <p className="border-t pt-2 text-xs tabular-nums text-muted-foreground">
                      <span className="font-medium text-foreground">{c.total}</span> nội dung · <span className="font-medium text-foreground">{c.published}</span> đã đăng
                    </p>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
