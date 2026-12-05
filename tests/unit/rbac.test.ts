import { describe, expect, it } from "vitest";
import { can, isRole, PERMISSIONS, permissionsFor, ROLES } from "@/lib/rbac";

describe("rbac", () => {
  it("admin has every permission", () => {
    for (const p of PERMISSIONS) expect(can("admin", p)).toBe(true);
  });
  it("only admin manages team and settings", () => {
    for (const r of ROLES.filter((r) => r !== "admin")) {
      expect(can(r, "team.manage")).toBe(false);
      expect(can(r, "settings.manage")).toBe(false);
    }
  });
  it("creators cannot approve their own work", () => {
    expect(can("content_creator", "approval.decide")).toBe(false);
    expect(can("designer", "approval.decide")).toBe(false);
    expect(can("reviewer", "approval.decide")).toBe(true);
  });
  it("viewer and sales are read-only", () => {
    expect(permissionsFor("viewer")).toEqual(["content.view"]);
    expect(permissionsFor("sales")).toEqual(["content.view"]);
  });
  it("validates role names", () => {
    expect(isRole("admin")).toBe(true);
    expect(isRole("root")).toBe(false);
  });
});
