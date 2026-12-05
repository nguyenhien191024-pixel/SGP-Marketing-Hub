import { describe, expect, it } from "vitest";
import { approvalInvalidated, checkMove, DEFAULT_STATUSES, isOverdue } from "@/lib/workflow";

describe("checkMove", () => {
  it("blocks moving directly to Approved", () => {
    expect(checkMove("approved", "approved", DEFAULT_STATUSES).ok).toBe(false);
  });
  it("blocks Scheduled/Published until approved", () => {
    for (const s of ["scheduled", "published", "tracking"]) {
      expect(checkMove(s, "none", DEFAULT_STATUSES).ok).toBe(false);
      expect(checkMove(s, "pending", DEFAULT_STATUSES).ok).toBe(false);
      expect(checkMove(s, "approved", DEFAULT_STATUSES).ok).toBe(true);
    }
  });
  it("allows pre-approval steps freely", () => {
    expect(checkMove("writing", "none", DEFAULT_STATUSES).ok).toBe(true);
    expect(checkMove("revision", "changes_requested", DEFAULT_STATUSES).ok).toBe(true);
  });
  it("rejects unknown statuses", () => {
    expect(checkMove("nope", "approved", DEFAULT_STATUSES).ok).toBe(false);
  });
});

describe("isOverdue", () => {
  const today = "2026-12-05";
  it("flags past deadlines for unfinished work", () => {
    expect(isOverdue({ deadline: "2026-12-01", publishDate: null, status: "writing" }, today, DEFAULT_STATUSES)).toBe(true);
  });
  it("ignores deadlines once done", () => {
    expect(isOverdue({ deadline: "2026-12-01", publishDate: "2026-12-10", status: "scheduled" }, today, DEFAULT_STATUSES)).toBe(false);
  });
  it("flags unpublished content past its publish date", () => {
    expect(isOverdue({ deadline: null, publishDate: "2026-12-04", status: "scheduled" }, today, DEFAULT_STATUSES)).toBe(true);
    expect(isOverdue({ deadline: null, publishDate: "2026-12-04", status: "published" }, today, DEFAULT_STATUSES)).toBe(false);
  });
});

describe("approvalInvalidated", () => {
  it("detects changes in sensitive fields only", () => {
    const before = { caption: "A", notes: "x", script: [] };
    expect(approvalInvalidated(before, { caption: "B" })).toBe(true);
    expect(approvalInvalidated(before, { caption: "A" })).toBe(false);
    expect(approvalInvalidated(before, { notes: "changed" })).toBe(false);
    expect(approvalInvalidated(before, { script: [{ scene: "1" }] })).toBe(true);
  });
});
