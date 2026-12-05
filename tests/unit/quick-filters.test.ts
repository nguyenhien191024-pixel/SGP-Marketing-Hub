import { describe, expect, it } from "vitest";
import { applyTab, countTabs, quickTabs, type QuickRow } from "@/lib/quick-filters";
import { DEFAULT_STATUSES } from "@/lib/workflow";

const base: QuickRow = { status: "writing", approvalStatus: "none", pillarId: "p1", publishDate: "2026-12-20", deadline: null, verificationNote: null, assigneeId: "u1", designerId: null, editorId: null };
const rows: QuickRow[] = [
  base,
  { ...base, approvalStatus: "pending", assigneeId: "u2" },
  { ...base, status: "revision", approvalStatus: "changes_requested", designerId: "u1", assigneeId: "u2" },
  { ...base, publishDate: "2026-12-01", pillarId: null },
  { ...base, publishDate: null, verificationNote: "Giá cần Sales xác nhận" },
  { ...base, status: "published", publishDate: "2026-11-20", verificationNote: "đã đăng" },
];
const ctx = { userId: "u1", today: "2026-12-05", statuses: DEFAULT_STATUSES };

describe("quick filter tabs", () => {
  it("counts every tab over the same rows", () => {
    const c = Object.fromEntries(countTabs(rows, ctx, quickTabs()).map((t) => [t.key, t.count]));
    expect(c).toEqual({ all: 6, mine: 5, pending: 1, changes: 1, overdue: 1, verify: 1, nopillar: 1, unscheduled: 1 });
  });
  it("applies the selected tab and falls back to all", () => {
    expect(applyTab(rows, ctx, quickTabs(), "overdue")).toHaveLength(1);
    expect(applyTab(rows, ctx, quickTabs(), "unknown")).toHaveLength(6);
    expect(applyTab(rows, ctx, quickTabs(["all", "mine"]), "pending")).toHaveLength(6);
  });
});
