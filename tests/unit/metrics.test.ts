import { describe, expect, it } from "vitest";
import {
  engagementRate,
  groupTotals,
  latestSnapshots,
  linearPace,
  mapMetricHeaders,
  monthValue,
  normalizeUrl,
  parseContentCode,
  parseCount,
  parseMetricDate,
  progressPct,
  readMetricRow,
} from "@/lib/metrics";

describe("parseCount", () => {
  it("accepts plain and thousand-separated whole numbers", () => {
    expect(parseCount("1234")).toBe(1234);
    expect(parseCount("1,234")).toBe(1234);
    expect(parseCount("1.234.567")).toBe(1234567);
    expect(parseCount("12 345")).toBe(12345);
    expect(parseCount(42)).toBe(42);
  });
  it("treats blanks as missing, not zero", () => {
    expect(parseCount("")).toBeNull();
    expect(parseCount("—")).toBeNull();
    expect(parseCount(undefined)).toBeNull();
  });
  it("rejects anything it would have to guess", () => {
    expect(parseCount("1.2K")).toBeNaN();
    expect(parseCount("12.5")).toBeNaN();
    expect(parseCount("-3")).toBeNaN();
    expect(parseCount(3.5)).toBeNaN();
  });
});

describe("dates and codes", () => {
  it("parses ISO and Vietnamese day-first dates, rejects impossible ones", () => {
    expect(parseMetricDate("2026-12-05")).toBe("2026-12-05");
    expect(parseMetricDate("05/12/2026")).toBe("2026-12-05");
    expect(parseMetricDate("31/02/2026")).toBeNull();
    expect(parseMetricDate("hôm qua")).toBeNull();
  });
  it("reads SGP content codes", () => {
    expect(parseContentCode("SGP-0042")).toBe(42);
    expect(parseContentCode("sgp12")).toBe(12);
    expect(parseContentCode("ABC-1")).toBeNull();
  });
  it("normalises post URLs for matching", () => {
    expect(normalizeUrl("https://www.facebook.com/sgp/posts/123/?ref=x#c")).toBe("facebook.com/sgp/posts/123");
    expect(normalizeUrl("https://m.facebook.com/sgp/posts/123")).toBe("facebook.com/sgp/posts/123");
    expect(normalizeUrl("not a url")).toBeNull();
  });
});

describe("CSV header mapping", () => {
  it("maps English, Vietnamese and accent-free headers", () => {
    expect(mapMetricHeaders(["Content ID", "Nền tảng", "Ngày đo", "Nguồn", "Lượt xem", "Tương tác", "Bình luận", "Ghi chú"])).toEqual([
      "code",
      "platform",
      "capturedAt",
      "source",
      "views",
      "engagement",
      "comments",
      null,
    ]);
    expect(mapMetricHeaders(["Permalink", "Reach", "Link clicks"])).toEqual(["url", "reach", "linkClicks"]);
  });
  it("keeps only the first column for a duplicated header", () => {
    expect(mapMetricHeaders(["Views", "Lượt xem"])).toEqual(["views", null]);
  });
});

describe("readMetricRow", () => {
  const cols = mapMetricHeaders(["Content ID", "Platform", "Captured At", "Source", "Views", "Engagement"]);
  it("parses a valid row", () => {
    const r = readMetricRow(["SGP-0007", "Facebook", "15/12/2026", "Meta Business Suite", "1,200", "36"], cols);
    expect(r).toEqual({
      ok: true,
      row: { code: 7, url: null, platform: "facebook", capturedAt: "2026-12-15", source: "Meta Business Suite", values: { views: 1200, engagement: 36 } },
    });
  });
  it("rejects rows without an identifier, without numbers, or with bad numbers/dates", () => {
    expect(readMetricRow(["", "facebook", "", "x", "10", ""], cols).ok).toBe(false);
    expect(readMetricRow(["SGP-1", "facebook", "", "x", "", ""], cols).ok).toBe(false);
    expect(readMetricRow(["SGP-1", "facebook", "", "x", "1.2K", ""], cols)).toMatchObject({ ok: false });
    expect(readMetricRow(["SGP-1", "facebook", "32/13/2026", "x", "5", ""], cols)).toMatchObject({ ok: false });
  });
});

describe("aggregation", () => {
  const rows = [
    { contentId: "a", platform: "facebook", capturedAt: "2026-12-02", views: 100, engagement: 5 },
    { contentId: "a", platform: "facebook", capturedAt: "2026-12-09", views: 400, engagement: 20 },
    { contentId: "a", platform: "tiktok", capturedAt: "2026-12-09", views: 1000, engagement: null },
    { contentId: "b", platform: "facebook", capturedAt: "2026-12-09", views: 600, engagement: 30 },
  ];
  it("keeps the latest snapshot per content × platform", () => {
    const latest = latestSnapshots(rows);
    expect(latest).toHaveLength(3);
    expect(latest.find((r) => r.contentId === "a" && r.platform === "facebook")?.views).toBe(400);
  });
  it("groups totals, counts distinct posts and computes a like-for-like rate", () => {
    const g = groupTotals(latestSnapshots(rows), (s) => s.platform);
    const fb = g.get("facebook")!;
    expect(fb.posts).toBe(2);
    expect(fb.views).toBe(1000);
    expect(engagementRate(fb)).toBeCloseTo(0.05);
    const tt = g.get("tiktok")!;
    expect(tt.views).toBe(1000);
    // no engagement recorded → no rate rather than 0 %
    expect(engagementRate(tt)).toBeNull();
  });
});

describe("KPI helpers", () => {
  const recs = [
    { platform: "facebook", metric: "views", periodStart: "2026-12-01", periodEnd: "2026-12-10", value: 1000, source: "MBS" },
    { platform: "facebook", metric: "views", periodStart: "2026-12-01", periodEnd: "2026-12-20", value: 2500, source: "MBS" },
    { platform: "facebook", metric: "views", periodStart: "2026-11-20", periodEnd: "2026-12-05", value: 9999, source: "spans months" },
  ];
  it("uses the latest record fully inside the month instead of summing snapshots", () => {
    expect(monthValue(recs, "facebook", "views", "2026-12-01", "2026-12-31")?.value).toBe(2500);
    expect(monthValue(recs, "facebook", "reach", "2026-12-01", "2026-12-31")).toBeNull();
  });
  it("computes linear pace and progress", () => {
    expect(linearPace(310, "2026-12-01", "2026-12-31", "2026-12-10")).toBe(100);
    expect(linearPace(310, "2026-12-01", "2026-12-31", "2026-11-30")).toBe(0);
    expect(linearPace(310, "2026-12-01", "2026-12-31", "2027-01-02")).toBe(310);
    expect(progressPct(50, 200)).toBe(25);
    expect(progressPct(null, 200)).toBeNull();
    expect(progressPct(5, 0)).toBeNull();
  });
});
