/**
 * Production workflow rules. Pure functions — unit tested in tests/unit/workflow.test.ts.
 * Idea → Planned → Content Writing → Internal Review → Design / Video Editing → Client Review
 * → Revision → Approved → Scheduled → Published → Performance Tracking
 */

export type StatusDef = {
  key: string;
  label: string;
  color: string;
  sortOrder: number;
  isSystem: boolean;
  requiresApproval: boolean;
  isDone: boolean;
};

export const DEFAULT_STATUSES: StatusDef[] = [
  { key: "idea", label: "Idea", color: "#94a3b8", requiresApproval: false, isDone: false },
  { key: "planned", label: "Planned", color: "#64748b", requiresApproval: false, isDone: false },
  { key: "writing", label: "Content Writing", color: "#0ea5e9", requiresApproval: false, isDone: false },
  { key: "internal_review", label: "Internal Review", color: "#8b5cf6", requiresApproval: false, isDone: false },
  { key: "production", label: "Design / Video Editing", color: "#06b6d4", requiresApproval: false, isDone: false },
  { key: "client_review", label: "Client Review", color: "#a855f7", requiresApproval: false, isDone: false },
  { key: "revision", label: "Revision", color: "#f97316", requiresApproval: false, isDone: false },
  { key: "approved", label: "Approved", color: "#22c55e", requiresApproval: true, isDone: true },
  { key: "scheduled", label: "Scheduled", color: "#2563eb", requiresApproval: true, isDone: true },
  { key: "published", label: "Published", color: "#15803d", requiresApproval: true, isDone: true },
  { key: "tracking", label: "Performance Tracking", color: "#0f766e", requiresApproval: true, isDone: true },
].map((s, i) => ({ ...s, sortOrder: (i + 1) * 10, isSystem: true }));

export const REVIEW_STATUSES: Record<string, "internal" | "client"> = {
  internal_review: "internal",
  client_review: "client",
};

export const PUBLISHED_STATUSES = ["published", "tracking"];
export const IN_PRODUCTION_STATUSES = ["planned", "writing", "production", "revision"];

/** Fields whose change after approval invalidates the approval. */
export const APPROVAL_SENSITIVE_FIELDS = [
  "title",
  "hook",
  "caption",
  "script",
  "cta",
  "hashtags",
  "designBrief",
  "motionBrief",
] as const;

export type MoveCheck = { ok: true } | { ok: false; reason: string };

export function checkMove(
  target: string,
  approvalStatus: string,
  statuses: Pick<StatusDef, "key" | "label" | "requiresApproval">[],
): MoveCheck {
  const def = statuses.find((s) => s.key === target);
  if (!def) return { ok: false, reason: "Trạng thái không tồn tại." };
  if (target === "approved") {
    return {
      ok: false,
      reason: "Chỉ Reviewer/Manager chuyển sang Approved bằng cách phê duyệt trong Approval Center.",
    };
  }
  if (def.requiresApproval && approvalStatus !== "approved") {
    return {
      ok: false,
      reason: `Nội dung chưa được phê duyệt nên không thể chuyển sang "${def.label}".`,
    };
  }
  return { ok: true };
}

export function isOverdue(
  item: { deadline: string | null; publishDate: string | null; status: string },
  today: string,
  statuses: Pick<StatusDef, "key" | "isDone">[],
): boolean {
  const done = statuses.find((s) => s.key === item.status)?.isDone ?? false;
  if (!done && item.deadline && item.deadline < today) return true;
  if (!PUBLISHED_STATUSES.includes(item.status) && item.publishDate && item.publishDate < today) {
    return true;
  }
  return false;
}

export function approvalInvalidated(
  before: Record<string, unknown>,
  patch: Record<string, unknown>,
): boolean {
  return APPROVAL_SENSITIVE_FIELDS.some(
    (f) => f in patch && JSON.stringify(patch[f] ?? null) !== JSON.stringify(before[f] ?? null),
  );
}
