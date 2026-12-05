import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

type GlobalDb = {
  __sgpDb?: Promise<DB>;
};
const g = globalThis as unknown as GlobalDb;

const MIGRATIONS_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), "drizzle");

export function dataDir() {
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), ".data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // Serverless (Vercel): one connection per instance. Use Supabase's *Session* pooler (port 5432)
    // so the advisory lock below holds for the whole migration.
    const client = postgres(url, { max: process.env.VERCEL ? 1 : 5, prepare: false });
    const db = drizzle(client, { schema });
    // Serialise first-boot work across concurrent cold starts.
    await client`select pg_advisory_lock(472019)`;
    try {
      if (process.env.DB_AUTO_MIGRATE === "true") {
        const { migrate } = await import("drizzle-orm/postgres-js/migrator");
        await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
      }
      await bootstrap(db);
    } finally {
      await client`select pg_advisory_unlock(472019)`;
    }
    return db;
  }

  if (process.env.NODE_ENV === "production" && process.env.ALLOW_EMBEDDED_DB !== "true") {
    throw new Error(
      "DATABASE_URL is not set. The embedded development database is disabled in production " +
        "(set ALLOW_EMBEDDED_DB=true only for local preview builds).",
    );
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR || path.join(dataDir(), "pglite");
  const client = new PGlite(dir);
  const pgDb = drizzle(client, { schema });
  await migrate(pgDb, { migrationsFolder: MIGRATIONS_DIR });
  const db = pgDb as unknown as DB;
  await bootstrap(db);
  return db;
}

async function bootstrap(db: DB) {
  const { ensureSystemData } = await import("./seed/system");
  await ensureSystemData(db);
}

/** Returns the shared database connection (lazy, one per server process). */
export function getDb(): Promise<DB> {
  if (!g.__sgpDb) {
    g.__sgpDb = connect().catch((err) => {
      g.__sgpDb = undefined;
      throw err;
    });
  }
  return g.__sgpDb;
}

export { schema };
