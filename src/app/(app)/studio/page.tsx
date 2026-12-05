import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { PenSquare } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { getDb, schema } from "@/lib/db";
import { getLookups } from "@/lib/data/lookups";
import { can } from "@/lib/rbac";
import { CONTENT_TYPES } from "@/lib/constants";
import { formatDateTime, formatShortDate } from "@/lib/dates";
import { contentCode } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { CreateContentDialog } from "@/components/shared/create-content-dialog";
import { ApprovalBadge, PillarTag, StatusBadge } from "@/components/shared/content-bits";

export const metadata = { title: "Content Studio · SGP Marketing Hub" };

export default async function StudioIndex() {
  const user = await requireUser();
  const db = await getDb();
  const [lookups, recent] = await Promise.all([
    getLookups(),
    db
      .select({
        id: schema.contentItems.id,
        seq: schema.contentItems.seq,
        title: schema.contentItems.title,
        status: schema.contentItems.status,
        approvalStatus: schema.contentItems.approvalStatus,
        contentType: schema.contentItems.contentType,
        pillarId: schema.contentItems.pillarId,
        publishDate: schema.contentItems.publishDate,
        updatedAt: schema.contentItems.updatedAt,
      })
      .from(schema.contentItems)
      .where(eq(schema.contentItems.archived, false))
      .orderBy(desc(schema.contentItems.updatedAt))
      .limit(40),
  ]);
  const pillarById = new Map(lookups.pillars.map((p) => [p.id, p]));
  return (
    <div>
      <PageHeader
        title="Content Studio"
        description="Viết caption, script video, brief thiết kế theo công thức AIDA, PAS, BAB, FAB, Storytelling, 4U. Tự động lưu và quản lý phiên bản."
        actions={can(user.role, "content.create") ? <CreateContentDialog lookups={lookups} /> : null}
      />
      <Card>
        <CardHeader title="Chỉnh sửa gần đây" description="Mở một nội dung để tiếp tục viết" />
        {recent.length === 0 ? (
          <EmptyState icon={PenSquare} title="Chưa có nội dung" description="Tạo nội dung mới hoặc chuyển ý tưởng từ Idea Library." />
        ) : (
          <ul className="divide-y">
            {recent.map((r) => (
              <li key={r.id}>
                <Link href={`/studio/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-surface-2/60">
                  <span className="w-20 shrink-0 font-mono text-[11px] text-muted-foreground">{contentCode(r.seq)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.title}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                      <PillarTag pillar={r.pillarId ? pillarById.get(r.pillarId) : null} />
                      {CONTENT_TYPES.find((t) => t.key === r.contentType)?.label}
                      <span>· Đăng {formatShortDate(r.publishDate)}</span>
                    </span>
                  </span>
                  <ApprovalBadge value={r.approvalStatus} />
                  <StatusBadge status={r.status} statuses={lookups.statuses} />
                  <span className="hidden w-32 text-right text-[11px] text-muted-foreground md:block">{formatDateTime(r.updatedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
