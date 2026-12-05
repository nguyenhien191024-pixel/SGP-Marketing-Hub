import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { can, type Permission, type Role, isRole } from "@/lib/rbac";
import { readSession } from "./session";

export type CurrentUser = { id: string; name: string; email: string; role: Role };

/** Data Access Layer: the single place that turns a session cookie into a verified user. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await readSession();
  if (!session) return null;
  const db = await getDb();
  const [user] = await db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      role: schema.users.role,
      active: schema.users.active,
    })
    .from(schema.users)
    .where(eq(schema.users.id, session.uid))
    .limit(1);
  if (!user || !user.active || !isRole(user.role)) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export class PermissionError extends Error {
  constructor(permission: Permission) {
    super(`Bạn không có quyền thực hiện thao tác này (${permission}).`);
    this.name = "PermissionError";
  }
}

/** For server actions: throws instead of redirecting so the action returns an error. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new PermissionError(permission);
  if (!can(user.role, permission)) throw new PermissionError(permission);
  return user;
}

/** For pages: redirects to dashboard when the role lacks access. */
export async function requirePagePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) redirect("/?denied=1");
  return user;
}
