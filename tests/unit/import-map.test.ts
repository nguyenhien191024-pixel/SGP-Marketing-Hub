import { describe, expect, it } from "vitest";
import { cellText, mapHeaders, mapStatus, parseDateCell, parseTimeCell, pillarCodeOf, splitCell } from "@/lib/import-map";

const statuses = [{ key: "planned", label: "Planned" }, { key: "published", label: "Published" }];

describe("import mapping", () => {
  it("maps SGP sheet headers and app export headers", () => {
    expect(mapHeaders(["NGÀY", "DẠNG", "PILLAR", "TITLE", "ON AIR", "LINK AIR", "TRẠNG THÁI", "xyz"])).toEqual([
      "publishDate", "format", "pillar", "title", "publishTime", "publishedUrl", "status", null,
    ]);
    expect(mapHeaders(["Content ID", "Publishing Date"])).toEqual(["code", "publishDate"]);
  });
  it("parses dates in several formats", () => {
    expect(parseDateCell("05/12/2026")).toBe("2026-12-05");
    expect(parseDateCell("2026-12-05")).toBe("2026-12-05");
    expect(parseDateCell("31/02/2026")).toBeNull();
    expect(parseDateCell(new Date(Date.UTC(2026, 11, 5)))).toBe("2026-12-05");
  });
  it("parses times", () => {
    expect(parseTimeCell("19h30")).toBe("19:30");
    expect(parseTimeCell("7:05")).toBe("07:05");
    expect(parseTimeCell("25:00")).toBeNull();
  });
  it("maps free-text statuses", () => {
    expect(mapStatus("On Air", statuses)).toBe("published");
    expect(mapStatus("Planned", statuses)).toBe("planned");
    expect(mapStatus("", statuses)).toBe("planned");
    expect(mapStatus("Processing", statuses)).toBe("writing");
  });
  it("extracts pillar codes and list cells", () => {
    expect(pillarCodeOf("P1. MÙA GỬI & LỊCH CHỐT")).toBe("P1");
    expect(pillarCodeOf("Khác")).toBeNull();
    expect(splitCell("Mỹ, Úc; Đức")).toEqual(["Mỹ", "Úc", "Đức"]);
    expect(cellText({ richText: [{ text: "a" }, { text: "b" }] })).toBe("ab");
  });
});
