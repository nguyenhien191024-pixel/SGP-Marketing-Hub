import { describe, expect, it } from "vitest";
import { addDays, addMonths, endOfMonth, formatDate, isValidISODate, monthGrid, startOfWeek, todayVN } from "@/lib/dates";

describe("dates", () => {
  it("uses Asia/Ho_Chi_Minh for today", () => {
    // 2026-12-04T18:30Z is already 05/12 01:30 in Vietnam
    expect(todayVN(new Date("2026-12-04T18:30:00Z"))).toBe("2026-12-05");
  });
  it("adds days and months safely", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  });
  it("weeks start on Monday", () => {
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30"); // Sunday → Monday before
    expect(monthGrid("2026-12-15")).toHaveLength(42);
    expect(monthGrid("2026-12-15")[0]).toBe("2026-11-30");
  });
  it("validates and formats", () => {
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(isValidISODate("2026-02-28")).toBe(true);
    expect(endOfMonth("2028-02-10")).toBe("2028-02-29");
    expect(formatDate("2026-12-05")).toBe("05/12/2026");
  });
});
