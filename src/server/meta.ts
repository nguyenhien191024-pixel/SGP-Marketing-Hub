"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/dal";
import { fail, ok, safeAction, type ActionResult } from "@/lib/action-result";
import { metaConfigured, runMetaSync } from "@/server/meta-sync";

/** Manual "sync now". Read-only towards Meta; writes only Hub metric records. */
export async function syncMetaNow(): Promise<ActionResult<{ channel: number; stored: number; scanned: number; unmatched: number }>> {
  return safeAction(async () => {
    const user = await requirePermission("metrics.edit");
    if (!metaConfigured()) return fail("Chưa cấu hình kết nối Facebook (META_PAGE_TOKEN).");
    const r = await runMetaSync({ actorId: user.id, trigger: "manual" });
    revalidatePath("/", "layout");
    if (!r.ok) return fail(r.error ?? "Đồng bộ thất bại.");
    return ok(
      { channel: r.channel.length, stored: r.posts.stored, scanned: r.posts.scanned, unmatched: r.unmatched.length },
      `Đã đồng bộ ${r.channel.length} chỉ số Page và ${r.posts.stored} bài.`,
    );
  });
}
