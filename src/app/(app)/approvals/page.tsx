import Link from "next/link";
import { desc, inArray } from "drizzle-orm";
import { BadgeCheck } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { getDb, schema } from "@/lib/db";
import { getLookups } from "@/lib/data/lookups";
import { can } from "@/lib/rbac";
import { formatDateTime, formatShortDate } from "@/lib/dates";
import { contentCode } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { ReviewItem } from "./review-item";

export const metadata = { title: "Approval Center · SGP Marketing Hub" };

const DECISION = {
  approved: { label: "Đã duyệt", tone: "success" },
  changes_requested: { label: "Yêu cầu sửa", tone: "danger" },
  rejected: { label: "Từ chối", tone: "danger" },
  cancelled: { label: "Đã huỷ", tone: "muted" },
  pending: { label: "Chờ duyệt", tone: "warning" },
} as const;

export default async function ApprovalsPage({ searchParams }: PageProps<"/approvals">) {
  const user = await requireUser();
  const { focus } = await searchParams;
  const db = await getDb();
  const lookups = await getLookups();
  const requests = await db.select().from(schema.approvalRequests).orderBy(desc(schema.approvalRequests.createdAt)).limit(200);
  const ids = [...new Set(requests.map((r) => r.contentId))];
  const [items, revisions] = ids.length
    ? await Promise.all([
        db.select().from(schema.contentItems).where(inArray(schema.contentItems.id, ids)),
        db.select().from(schema.contentRevisions).where(inArray(schema.contentRevisions.contentId, ids)),
      ])
    : [[], []];
  const byId = new Map(items.map((i) => [i.id, i]));
  const pending = requests.filter((r) => r.status === "pending" && byId.has(r.contentId));
  const history = requests.filter((r) => r.status !== "pending").slice(0, 60);
  const name = (id: string | null) => lookups.users.find((u) => u.id === id)?.name ?? "—";
  const canDecide = can(user.role, "approval.decide");

  const mine = pending.filter((r) => !r.reviewerId || r.reviewerId === user.id);
  const sorted = [...mine, ...pending.filter((r) => !mine.includes(r))];

  return (
    <div>
      <PageHeader
        title="Approval Center"
        description="Duyệt đúng phiên bản đã gửi. Nội dung chưa được phê duyệt không thể chuyển sang Scheduled/Published. Sửa nội dung sau khi duyệt sẽ tự huỷ phê duyệt."
      />
      {!canDecide ? <Notice tone="info" className="mb-4">Bạn có thể xem trạng thái duyệt. Chỉ Reviewer, Marketing Manager và Admin được phê duyệt.</Notice> : null}

      <h2 className="mb-2 text-sm font-semibold">Chờ duyệt ({pending.length})</h2>
      {sorted.length === 0 ? (
        <Card><EmptyState icon={BadgeCheck} title="Không có nội dung chờ duyệt" description="Mọi yêu cầu đã được xử lý." /></Card>
      ) : (
        <div className="space-y-3">
          {sorted.map((r) => {
            const item = byId.get(r.contentId)!;
            const revs = revisions.filter((v) => v.contentId === r.contentId).sort((a, b) => a.revision - b.revision);
            const current = revs.find((v) => v.revision === r.revision);
            const previousApproved = requests
              .filter((x) => x.contentId === r.contentId && x.revision < r.revision && x.status !== "pending")
              .sort((a, b) => b.revision - a.revision)[0];
            const prev = previousApproved ? revs.find((v) => v.revision === previousApproved.revision) : revs.filter((v) => v.revision < r.revision).at(-1);
            return (
              <ReviewItem
                key={r.id}
                defaultOpen={focus === r.contentId || sorted.length === 1}
                request={{ id: r.id, revision: r.revision, stage: r.stage, message: r.message, createdAt: formatDateTime(r.createdAt), requestedBy: name(r.requestedById), reviewer: r.reviewerId ? name(r.reviewerId) : null, isMine: r.requestedById === user.id }}
                content={{ id: item.id, code: contentCode(item.seq), title: item.title, publish: `${formatShortDate(item.publishDate)} ${item.publishTime ?? ""}`, verificationNote: item.verificationNote, stale: item.currentRevision !== r.revision }}
                snapshot={(current?.snapshot ?? {}) as Record<string, unknown>}
                previous={prev ? { revision: prev.revision, snapshot: prev.snapshot as Record<string, unknown> } : null}
                canDecide={canDecide}
              />
            );
          })}
        </div>
      )}

      <Card className="mt-6">
        <CardHeader title="Lịch sử phê duyệt" description="60 quyết định gần nhất" />
        {history.length === 0 ? <EmptyState title="Chưa có lịch sử" /> : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-2/60 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Thời điểm</th>
                  <th className="px-3 py-2 text-left font-medium">Nội dung</th>
                  <th className="px-3 py-2 text-left font-medium">Vòng</th>
                  <th className="px-3 py-2 text-left font-medium">Kết quả</th>
                  <th className="px-3 py-2 text-left font-medium">Reviewer</th>
                  <th className="px-3 py-2 text-left font-medium">Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {history.map((h) => {
                  const item = byId.get(h.contentId);
                  const d = DECISION[h.status as keyof typeof DECISION] ?? DECISION.pending;
                  return (
                    <tr key={h.id}>
                      <td className="whitespace-nowrap px-3 py-2">{formatDateTime(h.decidedAt ?? h.createdAt)}</td>
                      <td className="px-3 py-2">{item ? <Link className="hover:text-primary hover:underline" href={`/studio/${item.id}`}><span className="font-mono text-[10px] text-muted-foreground">{contentCode(item.seq)}</span> {item.title}</Link> : "—"} <span className="text-muted-foreground">v{h.revision}</span></td>
                      <td className="px-3 py-2">{h.stage === "client" ? "Client" : "Internal"}</td>
                      <td className="px-3 py-2"><Badge tone={d.tone}>{d.label}</Badge></td>
                      <td className="px-3 py-2">{name(h.reviewerId)}</td>
                      <td className="max-w-md px-3 py-2 text-muted-foreground">{h.decisionNote ?? ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
