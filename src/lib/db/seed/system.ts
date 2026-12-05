import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { DB } from "../index";
import * as schema from "../schema";
import { DEFAULT_STATUSES } from "@/lib/workflow";
import { hashPassword, randomPassword } from "@/lib/auth/password";
import { ROLES, ROLE_LABELS } from "@/lib/rbac";
import { loadPrivateSeed } from "./private";

/**
 * Non-sensitive system configuration. Business data (pricing, strategy, metrics) is never
 * committed — it comes from the gitignored seed/private/*.json file or from in-app import.
 */
const PLATFORMS = [
  { key: "facebook", name: "Facebook", active: true, color: "#1877f2" },
  { key: "tiktok", name: "TikTok", active: true, color: "#111827" },
  { key: "website", name: "Website", active: true, color: "#0e7490" },
  { key: "instagram", name: "Instagram", active: false, color: "#d946ef" },
  { key: "youtube", name: "YouTube", active: false, color: "#dc2626" },
  { key: "zalo", name: "Zalo OA", active: false, color: "#0068ff" },
];

const MARKETS = [
  { key: "us", name: "Mỹ", region: "Bắc Mỹ" },
  { key: "au", name: "Úc", region: "Châu Đại Dương" },
  { key: "de", name: "Đức", region: "Châu Âu" },
  { key: "eu", name: "Châu Âu (khác)", region: "Châu Âu" },
  { key: "sg", name: "Singapore", region: "Đông Nam Á" },
  { key: "ph", name: "Philippines", region: "Đông Nam Á" },
  { key: "kr", name: "Hàn Quốc", region: "Đông Á" },
  { key: "jp", name: "Nhật Bản", region: "Đông Á" },
  { key: "tw", name: "Đài Loan", region: "Đông Á" },
];

const SERVICES = [
  "Vận chuyển đường biển",
  "Vận chuyển đường hàng không",
  "International Express",
  "Gom hàng hộ",
  "Mua hàng hộ",
  "Vận chuyển máy móc",
  "Vận chuyển hàng cồng kềnh",
  "Vận chuyển hàng cá nhân",
  "Vận chuyển hàng doanh nghiệp",
];

/** Brand colours are editable in Settings → Giao diện. [cần xác minh với logo thực tế] */
export const DEFAULT_THEME = {
  primary: "#0b3a74",
  sky: "#1fa3dc",
  accent: "#f58220",
  verified: false,
  note: "Màu tạm theo định hướng Deep Blue / Sky Blue / Orange. Cần đối chiếu logo thực tế trước khi chốt.",
};

export async function ensureSystemData(db: DB) {
  const [{ count: statusCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.workflowStatuses);
  if (statusCount === 0) {
    await db.insert(schema.workflowStatuses).values(DEFAULT_STATUSES);
    await db.insert(schema.platforms).values(PLATFORMS.map((p, i) => ({ ...p, sortOrder: i })));
    await db.insert(schema.markets).values(MARKETS.map((m, i) => ({ ...m, sortOrder: i })));
    await db.insert(schema.services).values(SERVICES.map((name, i) => ({ name, sortOrder: i })));
    await db
      .insert(schema.appSettings)
      .values([
        { key: "theme", value: DEFAULT_THEME },
        { key: "workspace", value: { name: "SGP Marketing Hub", company: "SGP Logistics — Saigon Pacific", timezone: "Asia/Ho_Chi_Minh" } },
      ])
      .onConflictDoNothing();
  }

  const [{ count: userCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.users);
  if (userCount === 0) await seedUsers(db);

  await loadPrivateSeed(db);
}

async function seedUsers(db: DB) {
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@sgp.local").toLowerCase();
  if (process.env.NODE_ENV === "production" && (process.env.SEED_ADMIN_PASSWORD ?? "").length < 10) {
    throw new Error("SEED_ADMIN_PASSWORD (min 10 characters) must be set to create the first admin in production.");
  }
  const password = process.env.SEED_ADMIN_PASSWORD || randomPassword(14);
  const lines = [`Administrator: ${email} / ${password}`];

  await db.insert(schema.users).values({
    email,
    name: "Administrator",
    role: "admin",
    passwordHash: await hashPassword(password),
  });

  const demo =
    process.env.NODE_ENV !== "production" && (process.env.SEED_DEMO_USERS ?? "true") === "true";
  if (demo) {
    for (const role of ROLES.filter((r) => r !== "admin")) {
      const demoEmail = `${role.replace(/_/g, ".")}@sgp.local`;
      await db.insert(schema.users).values({
        email: demoEmail,
        name: `Demo ${ROLE_LABELS[role]}`,
        role,
        passwordHash: await hashPassword(password),
      });
      lines.push(`${ROLE_LABELS[role]}: ${demoEmail} / ${password}`);
    }
  }

  if (!process.env.SEED_ADMIN_PASSWORD) {
    const dir = path.join(/* turbopackIgnore: true */ process.cwd(), ".data");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "dev-credentials.txt"),
      `# Generated on first boot. Change these passwords in Settings → Team.\n${lines.join("\n")}\n`,
      { mode: 0o600 },
    );
    console.info("[seed] Initial accounts written to .data/dev-credentials.txt");
  }
}
