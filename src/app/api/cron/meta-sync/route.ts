import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { metaConfigured, runMetaSync } from "@/server/meta-sync";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Called once a day by Vercel Cron (vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return NextResponse.json({ ok: false }, { status: 401 });
  if (!metaConfigured()) return NextResponse.json({ ok: false, error: "meta_not_configured" });
  const report = await runMetaSync({ actorId: null, trigger: "cron" });
  // Summary only: no page data in the response body.
  return NextResponse.json({ ok: report.ok, channel: report.channel.length, posts: report.posts }, { status: report.ok ? 200 : 502 });
}
