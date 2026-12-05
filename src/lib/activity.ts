import "server-only";
import type { DB } from "@/lib/db";
import { schema } from "@/lib/db";

export async function logActivity(
  db: DB,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    summary?: string;
    meta?: Record<string, unknown>;
  },
) {
  await db.insert(schema.activityLog).values({
    actorId: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    summary: entry.summary ?? null,
    meta: entry.meta ?? null,
  });
}

export async function notify(
  db: DB,
  userIds: (string | null | undefined)[],
  n: { title: string; body?: string; link?: string },
) {
  const ids = [...new Set(userIds.filter((x): x is string => Boolean(x)))];
  if (ids.length === 0) return;
  await db.insert(schema.notifications).values(
    ids.map((userId) => ({ userId, title: n.title, body: n.body ?? null, link: n.link ?? null })),
  );
}
