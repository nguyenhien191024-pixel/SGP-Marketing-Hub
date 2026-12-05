import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export async function listViews(userId: string, page: string) {
  const db = await getDb();
  return db
    .select({ id: schema.savedViews.id, name: schema.savedViews.name, query: schema.savedViews.query })
    .from(schema.savedViews)
    .where(and(eq(schema.savedViews.userId, userId), eq(schema.savedViews.page, page)))
    .orderBy(asc(schema.savedViews.createdAt));
}
