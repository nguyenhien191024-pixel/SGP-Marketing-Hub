import type { LookupsClient } from "@/lib/lookups-client";
import type { ScriptScene } from "@/lib/db/schema";
import { contentCode } from "@/lib/utils";
import { CONTENT_TYPES } from "@/lib/constants";

type Exportable = {
  seq: number; title: string; hook: string | null; caption: string | null; cta: string | null; hashtags: string | null;
  script: ScriptScene[]; designBrief: string | null; motionBrief: string | null; pillarId: string | null; angleId: string | null;
  format: string | null; contentType: string; platforms: string[]; publishDate: string | null; publishTime: string | null;
  referenceLink: string | null; footageLink: string | null;
};

export function buildExport(kind: "md" | "txt", c: Exportable, lookups: LookupsClient) {
  const pillar = lookups.pillars.find((p) => p.id === c.pillarId);
  const angle = lookups.angles.find((a) => a.id === c.angleId);
  const h = (t: string, level = 2) => (kind === "md" ? `${"#".repeat(level)} ${t}` : t.toUpperCase());
  const lines: string[] = [
    h(`${contentCode(c.seq)} — ${c.title}`, 1),
    "",
    `Pillar: ${pillar ? `${pillar.code}. ${pillar.name}` : "—"} | Angle: ${angle?.name ?? "—"}`,
    `Loại: ${CONTENT_TYPES.find((t) => t.key === c.contentType)?.label ?? c.contentType} | Format: ${c.format ?? "—"} | Nền tảng: ${c.platforms.join(", ") || "—"}`,
    `Lịch đăng: ${c.publishDate ?? "—"} ${c.publishTime ?? ""} (Asia/Ho_Chi_Minh)`,
    "",
  ];
  if (c.hook) lines.push(h("Hook"), c.hook, "");
  if (c.caption) lines.push(h("Caption"), c.caption, "");
  if (c.cta) lines.push(h("CTA"), c.cta, "");
  if (c.hashtags) lines.push(h("Hashtag"), c.hashtags, "");
  if (c.script.length) {
    lines.push(h("Script"));
    if (kind === "md") {
      lines.push("| # | Scene | Duration | Voice-over | On-screen Text | Visual | Footage | Motion | Effect | Sound | Notes |", "|---|---|---|---|---|---|---|---|---|---|---|");
      const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, "<br>");
      c.script.forEach((s, i) =>
        lines.push(`| ${i + 1} | ${cell(s.scene)} | ${cell(s.duration)} | ${cell(s.voiceOver)} | ${cell(s.onScreenText)} | ${cell(s.visual)} | ${cell(s.footage)} | ${cell(s.motionGraphic)} | ${cell(s.editingEffect)} | ${cell(s.soundEffect)} | ${cell(s.notes)} |`),
      );
    } else {
      c.script.forEach((s, i) => {
        lines.push(`[${i + 1}] ${s.scene} (${s.duration || "?"})`);
        if (s.voiceOver) lines.push(`  VO: ${s.voiceOver}`);
        if (s.onScreenText) lines.push(`  Text: ${s.onScreenText}`);
        if (s.visual) lines.push(`  Visual: ${s.visual}`);
        if (s.footage) lines.push(`  Footage: ${s.footage}`);
        if (s.motionGraphic) lines.push(`  Motion: ${s.motionGraphic}`);
        if (s.soundEffect) lines.push(`  Sound: ${s.soundEffect}`);
        if (s.notes) lines.push(`  Notes: ${s.notes}`);
      });
    }
    lines.push("");
  }
  if (c.designBrief) lines.push(h("Design Brief"), c.designBrief, "");
  if (c.motionBrief) lines.push(h("Motion Graphic Brief"), c.motionBrief, "");
  if (c.referenceLink) lines.push(`Reference: ${c.referenceLink}`);
  if (c.footageLink) lines.push(`Footage: ${c.footageLink}`);
  return { filename: `${contentCode(c.seq)}.${kind}`, text: lines.join("\n") };
}
