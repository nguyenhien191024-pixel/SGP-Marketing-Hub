import { requireUser } from "@/lib/auth/dal";
import { getLookups } from "@/lib/data/lookups";
import { listContent, readFilters } from "@/lib/data/content";
import { addDays, endOfMonth, isValidISODate, monthGrid, startOfMonth, startOfWeek, todayVN } from "@/lib/dates";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { CountTabs } from "@/components/shared/count-tabs";
import { SavedViews } from "@/components/shared/saved-views";
import { applyTab, countTabs, quickTabs } from "@/lib/quick-filters";
import { listViews } from "@/lib/data/views";
import { CalendarToolbar } from "./calendar-toolbar";
import { MonthView } from "./month-view";
import { WeekView } from "./week-view";
import { TableView } from "./table-view";
import { TimelineView } from "./timeline-view";

export const metadata = { title: "Content Calendar · SGP Marketing Hub" };

const VIEWS = ["month", "week", "table", "timeline"] as const;
type View = (typeof VIEWS)[number];

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const user = await requireUser();
  const sp = await searchParams;
  const view: View = VIEWS.includes(sp.view as View) ? (sp.view as View) : "month";
  const today = todayVN();
  const anchor =
    typeof sp.date === "string" && isValidISODate(sp.date)
      ? sp.date
      : typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month)
        ? `${sp.month}-01`
        : today;

  let from: string;
  let to: string;
  if (view === "week") {
    from = startOfWeek(anchor);
    to = addDays(from, 6);
  } else if (view === "month") {
    const grid = monthGrid(anchor);
    from = grid[0];
    to = grid[41];
  } else {
    from = startOfMonth(anchor);
    to = endOfMonth(anchor);
  }

  const filters = readFilters(sp);
  const [allRows, lookups, views] = await Promise.all([
    listContent({ ...filters, from, to, includeUnscheduled: view === "table" }),
    getLookups(),
    listViews(user.id, "/calendar"),
  ]);
  const ctx = { userId: user.id, today, statuses: lookups.statuses };
  const tabs = quickTabs(view === "table" ? undefined : ["all", "mine", "pending", "changes", "overdue", "verify", "nopillar"]);
  const tab = typeof sp.tab === "string" ? sp.tab : "all";
  const rows = applyTab(allRows, ctx, tabs, tab);

  const perms = {
    create: can(user.role, "content.create"),
    edit: can(user.role, "content.edit"),
    move: can(user.role, "content.move"),
    delete: can(user.role, "content.delete"),
    import: can(user.role, "data.import"),
    export: can(user.role, "data.export"),
  };

  return (
    <div>
      <PageHeader
        title="Content Calendar"
        description="Lập kế hoạch, kéo thả để đổi ngày đăng, theo dõi trạng thái sản xuất. Múi giờ Asia/Ho_Chi_Minh."
      >
        <CalendarToolbar view={view} anchor={anchor} today={today} lookups={lookups} perms={perms} />
        <FilterBar
          search
          filters={[
            { key: "platform", label: "Nền tảng", options: lookups.platforms.map((p) => ({ value: p.key, label: p.name })) },
            { key: "pillar", label: "Pillar", options: lookups.pillars.map((p) => ({ value: p.id, label: `${p.code}. ${p.name}` })) },
            { key: "market", label: "Thị trường", options: lookups.markets.map((m) => ({ value: m.key, label: m.name })) },
            { key: "campaign", label: "Campaign", options: lookups.campaigns.map((c) => ({ value: c.id, label: c.name })) },
            { key: "status", label: "Trạng thái", options: lookups.statuses.map((s) => ({ value: s.key, label: s.label })) },
            { key: "assignee", label: "Người phụ trách", options: lookups.users.map((u) => ({ value: u.id, label: u.name })) },
          ]}
        >
          <SavedViews page="/calendar" views={views} />
        </FilterBar>
        <CountTabs tabs={countTabs(allRows, ctx, tabs)} />
      </PageHeader>

      {view === "month" ? (
        <MonthView anchor={anchor} today={today} rows={rows} lookups={lookups} canMove={perms.edit} canCreate={perms.create} />
      ) : view === "week" ? (
        <WeekView from={from} today={today} rows={rows} lookups={lookups} canMove={perms.edit} />
      ) : view === "table" ? (
        <TableView rows={rows} lookups={lookups} today={today} perms={perms} />
      ) : (
        <TimelineView from={from} to={to} today={today} rows={rows} lookups={lookups} />
      )}
    </div>
  );
}
