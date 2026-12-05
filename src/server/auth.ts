"use server";

import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession } from "@/lib/auth/session";
import { logActivity } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth/dal";

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu").max(200),
  next: z.string().optional(),
});

// Simple in-memory throttle (per process) against password guessing.
const attempts = new Map<string, { count: number; until: number }>();

export type LoginState = { error?: string } | undefined;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
  const { email, password, next } = parsed.data;

  const throttle = attempts.get(email);
  if (throttle && throttle.until > Date.now()) {
    return { error: "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút." };
  }

  const db = await getDb();
  const [user] = await db
    .select()
    .from(schema.users)
    .where(sql`lower(${schema.users.email}) = ${email}`)
    .limit(1);

  const valid = user && user.active && (await verifyPassword(password, user.passwordHash));
  if (!valid) {
    const count = (throttle?.count ?? 0) + 1;
    attempts.set(email, { count, until: count >= 5 ? Date.now() + 5 * 60_000 : 0 });
    return { error: "Email hoặc mật khẩu không đúng." };
  }
  attempts.delete(email);

  await createSession({ uid: user.id, role: user.role });
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(sql`${schema.users.id} = ${user.id}`);
  await logActivity(db, { actorId: user.id, action: "auth.login", entityType: "user", entityId: user.id, summary: "Đăng nhập" });

  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  redirect(target);
}

export async function logout() {
  const user = await getCurrentUser();
  if (user) {
    const db = await getDb();
    await logActivity(db, { actorId: user.id, action: "auth.logout", entityType: "user", entityId: user.id, summary: "Đăng xuất" });
  }
  await destroySession();
  redirect("/login");
}
