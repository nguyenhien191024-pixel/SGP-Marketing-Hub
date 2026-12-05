import { describe, expect, it } from "vitest";
import { findForbiddenTerms, formatDuration, parseDuration } from "@/lib/formulas";
import { diffLines } from "@/lib/diff";

describe("claim rules", () => {
  it("finds forbidden terms case-insensitively", () => {
    expect(findForbiddenTerms("Giá RẺ NHẤT thị trường, bao thuế 100%", ["rẻ nhất", "bao thuế", "cam kết"])).toEqual(["rẻ nhất", "bao thuế"]);
    expect(findForbiddenTerms(null, ["x"])).toEqual([]);
  });
});

describe("durations", () => {
  it("parses and formats scene durations", () => {
    expect(parseDuration("15s")).toBe(15);
    expect(parseDuration("1:05")).toBe(65);
    expect(parseDuration("abc")).toBe(0);
    expect(formatDuration(65)).toBe("1:05");
  });
});

describe("diffLines", () => {
  it("marks added and removed lines", () => {
    const d = diffLines("a\nb\nc", "a\nB\nc");
    expect(d.filter((x) => x.type === "del").map((x) => x.text)).toEqual(["b"]);
    expect(d.filter((x) => x.type === "add").map((x) => x.text)).toEqual(["B"]);
  });
});
