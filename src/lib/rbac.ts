/**
 * Role-Based Access Control. Pure module (no server imports) so it can be unit-tested
 * and used to hide UI. The source of truth is always the server-side check in
 * `requirePermission()` (src/lib/auth/dal.ts).
 */
export const ROLES = [
  "admin",
  "marketing_manager",
  "content_creator",
  "designer",
  "video_editor",
  "reviewer",
  "sales",
  "viewer",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  marketing_manager: "Marketing Manager",
  content_creator: "Content Creator",
  designer: "Designer",
  video_editor: "Video Editor",
  reviewer: "Reviewer",
  sales: "Sales",
  viewer: "Viewer",
};

export const PERMISSIONS = [
  "content.view",
  "content.create",
  "content.edit",
  "content.delete",
  "content.move",
  "content.schedule",
  "approval.request",
  "approval.decide",
  "idea.manage",
  "strategy.manage",
  "brand.edit",
  "brand.verify",
  "metrics.edit",
  "data.import",
  "data.export",
  "activity.view",
  "settings.manage",
  "team.manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const PRODUCTION: Permission[] = [
  "content.view",
  "content.create",
  "content.edit",
  "content.move",
  "approval.request",
  "idea.manage",
];

const MATRIX: Record<Role, readonly Permission[]> = {
  admin: PERMISSIONS,
  marketing_manager: PERMISSIONS.filter((p) => p !== "settings.manage" && p !== "team.manage"),
  content_creator: [...PRODUCTION, "metrics.edit", "data.import"],
  designer: PRODUCTION.filter((p) => p !== "content.create"),
  video_editor: PRODUCTION.filter((p) => p !== "content.create"),
  reviewer: ["content.view", "approval.decide"],
  sales: ["content.view"],
  viewer: ["content.view"],
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function can(role: string | null | undefined, permission: Permission): boolean {
  if (!isRole(role)) return false;
  return MATRIX[role].includes(permission);
}

export function permissionsFor(role: string): Permission[] {
  return isRole(role) ? [...MATRIX[role]] : [];
}
