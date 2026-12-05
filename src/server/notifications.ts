"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";

export async function listNotifications() {
  const user = await getCurrentUser();
  if (!user) return [];
  const db = await getDb();
  return db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, user.id))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(20);
}

export async function markNotificationsRead() {
  const user = await getCurrentUser();
  if (!user) return;
  const db = await getDb();
  await db
    .update(schema.notifications)
    .set({ read: true })
    .where(and(eq(schema.notifications.userId, user.id), eq(schema.notifications.read, false)));
  revalidatePath("/", "layout");
}
