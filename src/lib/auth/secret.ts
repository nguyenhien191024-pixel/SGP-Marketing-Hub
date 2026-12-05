import "server-only";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

let cached: Uint8Array | null = null;

/** HMAC key for session JWTs. Required via env in production; generated locally in development. */
export function sessionSecret(): Uint8Array {
  if (cached) return cached;
  let secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_EMBEDDED_DB !== "true") {
      throw new Error("SESSION_SECRET must be set in production.");
    }
    const dir = path.join(/* turbopackIgnore: true */ process.cwd(), ".data");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, "dev-secret");
    if (!fs.existsSync(file)) fs.writeFileSync(file, randomBytes(48).toString("base64"), { mode: 0o600 });
    secret = fs.readFileSync(file, "utf8").trim();
  }
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
  cached = new TextEncoder().encode(secret);
  return cached;
}
