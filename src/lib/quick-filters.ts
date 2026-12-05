/**
 * Quick filter tabs with live counts ("Quá hạn 5", "Chờ duyệt 3"…). Pure module — unit tested.
 * Counts are computed over rows that already match the page's other filters.
 */
import { isOverdue, type StatusDef } from "./workflow";

export type QuickRow = {
  status: string;
  approvalStatus: string;
  pillarId: string | null;
  publishDate: string | null;
  deadline: string | null;
  verificationNote: string | null;
  assigneeId: string | null;
  designerId: string | null;
  editorId: string | null;
};

export type QuickCtx = { userId: string; today: string; statuses: Pick<StatusDef, "key" | "isDone">[] };

export type QuickTab = { key: string; label: string; hint: string; test: (r: QuickRow, c: QuickCtx) => boolean };

export const CONTENT_TABS: QuickTab[] = [
  { key: "all", label: "Tất cả", hint: "Mọi nội dung khớp bộ lọc", test: () => true },
  { key: "mine", label: "Việc của tôi", hint: "Bạn phụ trách, thiết kế hoặc dựng video", test: (r, c) => [r.assigneeId, r.designerId, r.editorId].includes(c.userId) },
  { key: "pending", label: "Chờ duyệt", hint: "Đã gửi duyệt, chưa có quyết định", test: (r) => r.approvalStatus === "pending" },
  { key: "changes", label: "Cần sửa", hint: "Reviewer yêu cầu sửa hoặc đang ở Revision", test: (r) => r.approvalStatus === "changes_requested" || r.approvalStatus === "rejected" || r.status === "revision" },
  { key: "overdue", label: "Quá hạn", hint: "Quá deadline hoặc quá ngày đăng mà chưa đăng", test: (r, c) => isOverdue(r, c.today, c.statuses) },
  { key: "verify", label: "Cần xác minh", hint: "Có thông tin giá/chính sách chờ xác nhận", test: (r) => Boolean(r.verificationNote) && r.status !== "published" && r.status !== "tracking" },
  { key: "nopillar", label: "Chưa gắn pillar", hint: "Chưa thuộc Content Pillar nào", test: (r) => !r.pillarId },
  { key: "unscheduled", label: "Chưa có ngày đăng", hint: "Chưa xếp lịch", test: (r) => !r.publishDate },
];

export function quickTabs(keys?: string[]): QuickTab[] {
  return keys ? CONTENT_TABS.filter((t) => keys.includes(t.key)) : CONTENT_TABS;
}

export function countTabs<T extends QuickRow>(rows: T[], ctx: QuickCtx, tabs: QuickTab[]) {
  return tabs.map((t) => ({ key: t.key, label: t.label, hint: t.hint, count: rows.filter((r) => t.test(r, ctx)).length }));
}

export function applyTab<T extends QuickRow>(rows: T[], ctx: QuickCtx, tabs: QuickTab[], key: string | undefined): T[] {
  const tab = tabs.find((t) => t.key === key);
  return tab && tab.key !== "all" ? rows.filter((r) => tab.test(r, ctx)) : rows;
}
