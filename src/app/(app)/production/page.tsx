import { requireUser } from "@/lib/auth/dal";
import { getLookups } from "@/lib/data/lookups";
import { listContent, readFilters } from "@/lib/data/content";
import { can } from "@/lib/rbac";
import { todayVN, addDays } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { CountTabs } from "@/components/shared/count-tabs";
import { SavedViews } from "@/components/shared/saved-views";
import { applyTab, countTabs, quickTabs } from "@/lib/quick-filters";
import { listViews } from "@/lib/data/views";
import { CreateContentDialog } from "@/components/shared/create-content-dialog";
import { KanbanBoard } from "./kanban-board";

export const metadata = { title: "Production · SGP Marketing Hub" };

export default async function ProductionPage({ searchParams }: PageProps<"/production">) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayVN();
  const range = typeof sp.range === "string" ? sp.range : "active";
  const filters = readFilters(sp);
  // Default: everything not yet published + items published in the last 14 days.
  const [rows, lookups, views] = await Promise.all([listContent(filters), getLookups(), listViews(user.id, "/production")]);
  const inRange = rows.filter((r) => {
    if (range === "all") return true;
    if (r.status === "published" || r.status === "tracking") return (r.publishDate ?? "") >= addDays(today, -14);
    return true;
  });
  const ctx = { userId: user.id, today, statuses: lookups.statuses };
  const tabs = quickTabs(["all", "mine", "pending", "changes", "overdue", "verify", "nopillar", "unscheduled"]);
  const visible = applyTab(inRange, ctx, tabs, typeof sp.tab === "string" ? sp.tab : "all");
  return (
    <div>
      <PageHeader
        title="Production"
        description="Kanban theo workflow Idea → Planned → Writing → Review → Design/Video → Client Review → Revision → Approved → Scheduled → Published → Tracking. Kéo thả để chuyển trạng thái."
        actions={can(user.role, "content.create") ? <CreateContentDialog lookups={lookups} /> : null}
      >
        <FilterBar
          search
          filters={[
            { key: "range", label: "Phạm vi", defaultValue: range, options: [{ value: "active", label: "Đang làm + 14 ngày" }, { value: "all", label: "Tất cả" }] },
            { key: "pillar", label: "Pillar", options: lookups.pillars.map((p) => ({ value: p.id, label: `${p.code}. ${p.name}` })) },
            { key: "assignee", label: "Người phụ trách", options: lookups.users.map((u) => ({ value: u.id, label: u.name })) },
            { key: "platform", label: "Nền tảng", options: lookups.platforms.map((p) => ({ value: p.key, label: p.name })) },
            { key: "campaign", label: "Campaign", options: lookups.campaigns.map((c) => ({ value: c.id, label: c.name })) },
          ]}
        >
          <SavedViews page="/production" views={views} />
        </FilterBar>
        <CountTabs tabs={countTabs(inRange, ctx, tabs)} />
      </PageHeader>
      <KanbanBoard rows={visible} lookups={lookups} today={today} canMove={can(user.role, "content.move")} />
    </div>
  );
}
