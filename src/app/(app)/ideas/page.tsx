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
import { IdeaCard, NewIdeaButton } from "./ideas-client";

export const metadata = { title: "Idea Library · SGP Marketing Hub" };

export default async function IdeasPage({ searchParams }: PageProps<"/ideas">) {
  const user = await requireUser();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const status = str("status") || "open";
  const db = await getDb();
  const where: SQL[] = [];
  if (status === "open") where.push(or(eq(schema.ideas.status, "new"), eq(schema.ideas.status, "shortlisted"))!);
  else if (status !== "all") where.push(eq(schema.ideas.status, status));
  if (str("pillar")) where.push(eq(schema.ideas.pillarId, str("pillar")));
  if (str("priority")) where.push(eq(schema.ideas.priority, str("priority")));
  if (str("q")) {
    const q = `%${str("q").slice(0, 100)}%`;
    where.push(or(ilike(schema.ideas.title, q), ilike(schema.ideas.hook, q), ilike(schema.ideas.concept, q))!);
  }
  const [rows, lookups] = await Promise.all([
    db.select().from(schema.ideas).where(where.length ? and(...where) : undefined).orderBy(desc(schema.ideas.updatedAt)).limit(300),
    getLookups(),
  ]);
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
            {
              key: "status",
              label: "Trạng thái",
              defaultValue: status,
              options: [{ value: "open", label: "Đang mở (Mới + Đã chọn)" }, { value: "all", label: "Tất cả" }, ...Object.entries(IDEA_STATUSES).map(([value, label]) => ({ value, label }))],
            },
            { key: "pillar", label: "Pillar", options: lookups.pillars.map((p) => ({ value: p.id, label: `${p.code}. ${p.name}` })) },
            { key: "priority", label: "Ưu tiên", options: [{ value: "urgent", label: "Khẩn" }, { value: "high", label: "Cao" }, { value: "medium", label: "Trung bình" }, { value: "low", label: "Thấp" }] },
          ]}
        />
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
