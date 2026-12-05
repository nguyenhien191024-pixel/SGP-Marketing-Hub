import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { Lightbulb } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { getDb, schema } from "@/lib/db";
import { getLookups } from "@/lib/data/lookups";
import { can } from "@/lib/rbac";
import { IDEA_STATUSES } from "@/lib/constants";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { FilterBar } from "@/components/shared/filter-bar";
import { CountTabs } from "@/components/shared/count-tabs";
import { SavedViews } from "@/components/shared/saved-views";
import { listViews } from "@/lib/data/views";
import { IdeaCard, NewIdeaButton } from "./ideas-client";

export const metadata = { title: "Idea Library · SGP Marketing Hub" };

export default async function IdeasPage({ searchParams }: PageProps<"/ideas">) {
  const user = await requireUser();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const status = str("status") || "open";
  const db = await getDb();
  const where: SQL[] = [];
  if (str("pillar")) where.push(eq(schema.ideas.pillarId, str("pillar")));
  if (str("priority")) where.push(eq(schema.ideas.priority, str("priority")));
  if (str("q")) {
    const q = `%${str("q").slice(0, 100)}%`;
    where.push(or(ilike(schema.ideas.title, q), ilike(schema.ideas.hook, q), ilike(schema.ideas.concept, q))!);
  }
  const [matching, lookups, views] = await Promise.all([
    db.select().from(schema.ideas).where(where.length ? and(...where) : undefined).orderBy(desc(schema.ideas.updatedAt)).limit(1000),
    getLookups(),
    listViews(user.id, "/ideas"),
  ]);
  // Status is applied in memory so every tab can show its live count.
  const isOpen = (s: string) => s === "new" || s === "shortlisted";
  const TABS: { key: string; label: string; hint: string; test: (i: (typeof matching)[number]) => boolean }[] = [
    { key: "open", label: "Đang mở", hint: "Mới + Đã chọn", test: (i) => isOpen(i.status) },
    { key: "new", label: IDEA_STATUSES.new, hint: "Chưa đánh giá", test: (i) => i.status === "new" },
    { key: "shortlisted", label: "Shortlist", hint: "Đã chọn để làm", test: (i) => i.status === "shortlisted" },
    { key: "urgent", label: "Ưu tiên cao", hint: "Khẩn hoặc Cao, đang mở", test: (i) => isOpen(i.status) && (i.priority === "urgent" || i.priority === "high") },
    { key: "nopillar", label: "Chưa gắn pillar", hint: "Đang mở, chưa thuộc pillar nào", test: (i) => isOpen(i.status) && !i.pillarId },
    { key: "converted", label: "Đã thành nội dung", hint: "Đã chuyển sang Content Calendar", test: (i) => i.status === "converted" },
    { key: "archived", label: IDEA_STATUSES.archived, hint: "Đã lưu trữ", test: (i) => i.status === "archived" },
    { key: "all", label: "Tất cả", hint: "Mọi trạng thái", test: () => true },
  ];
  const activeTab = TABS.find((t) => t.key === status) ?? TABS[0];
  const rows = matching.filter(activeTab.test).slice(0, 300);
  const editable = can(user.role, "idea.manage");
  const canConvert = can(user.role, "content.create");
  const focus = str("focus");
  const client = JSON.parse(JSON.stringify(rows)) as typeof rows;
  const lk = JSON.parse(JSON.stringify(lookups)) as typeof lookups;

  return (
    <div>
      <PageHeader
        title="Idea Library"
        description="Kho ý tưởng gắn Pillar/Angle. Chọn lọc (shortlist) rồi chuyển thành nội dung để đưa vào Content Calendar."
        actions={editable ? <NewIdeaButton lookups={lk} /> : null}
      >
        <FilterBar
          search
          filters={[
            { key: "pillar", label: "Pillar", options: lookups.pillars.map((p) => ({ value: p.id, label: `${p.code}. ${p.name}` })) },
            { key: "priority", label: "Ưu tiên", options: [{ value: "urgent", label: "Khẩn" }, { value: "high", label: "Cao" }, { value: "medium", label: "Trung bình" }, { value: "low", label: "Thấp" }] },
          ]}
        >
          <SavedViews page="/ideas" views={views} />
        </FilterBar>
        <CountTabs param="status" defaultKey="open" tabs={TABS.map((t) => ({ key: t.key, label: t.label, hint: t.hint, count: matching.filter(t.test).length }))} />
      </PageHeader>
      {client.length === 0 ? (
        <Card>
          <EmptyState icon={Lightbulb} title="Chưa có ý tưởng phù hợp bộ lọc" description="Thêm ý tưởng mới hoặc đổi bộ lọc trạng thái." action={editable ? <NewIdeaButton lookups={lk} /> : null} />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {client.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} lookups={lk} editable={editable} canConvert={canConvert} focused={focus === idea.id} />
          ))}
        </div>
      )}
    </div>
  );
}
