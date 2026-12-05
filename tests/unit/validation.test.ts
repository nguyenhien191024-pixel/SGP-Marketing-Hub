import { describe, expect, it } from "vitest";
import { ContentInputSchema, PriceEntrySchema } from "@/lib/validation";

describe("validation", () => {
  it("normalises empty strings to null and rejects unsafe links", () => {
    const ok = ContentInputSchema.parse({ title: "Gửi hàng đi Mỹ", hook: "  ", publishDate: "2026-12-05" });
    expect(ok.hook).toBeNull();
    expect(() => ContentInputSchema.parse({ title: "ab", referenceLink: "javascript:alert(1)" })).toThrow();
    expect(() => ContentInputSchema.parse({ title: "ab", publishDate: "05/12/2026" })).toThrow();
  });
  it("requires price and route", () => {
    expect(() => PriceEntrySchema.parse({ route: "", price: "", unit: "VND/kg", verification: "pending" })).toThrow();
  });
});
