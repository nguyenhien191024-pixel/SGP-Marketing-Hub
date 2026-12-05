import { diffLines } from "@/lib/diff";
import { cn } from "@/lib/utils";

type Scene = { scene?: string; duration?: string; voiceOver?: string; onScreenText?: string; visual?: string };

/** Flattens a content snapshot into comparable text. */
export function snapshotText(s: Record<string, unknown>): string {
  const parts: string[] = [];
  const add = (label: string, v: unknown) => {
    if (v === null || v === undefined || v === "") return;
    parts.push(`## ${label}`, String(v), "");
  };
  add("Tiêu đề", s.title);
  add("Hook", s.hook);
  add("Caption", s.caption);
  add("CTA", s.cta);
  add("Hashtag", s.hashtags);
  const script = (s.script as Scene[] | undefined) ?? [];
  if (script.length) {
    parts.push("## Script");
    script.forEach((sc, i) => parts.push(`[${i + 1}] ${sc.scene ?? ""} (${sc.duration ?? ""}) VO: ${sc.voiceOver ?? ""} | Text: ${sc.onScreenText ?? ""} | Visual: ${sc.visual ?? ""}`));
    parts.push("");
  }
  add("Design Brief", s.designBrief);
  add("Motion Brief", s.motionBrief);
  return parts.join("\n");
}

export function DiffView({ before, after }: { before: string; after: string }) {
  const lines = diffLines(before, after);
  const changed = lines.some((l) => l.type !== "same");
  if (!changed) return <p className="text-xs text-muted-foreground">Không có khác biệt.</p>;
  return (
    <pre className="scroll-thin max-h-[60vh] overflow-auto whitespace-pre-wrap rounded border bg-surface-2/40 p-2 font-sans text-xs leading-relaxed">
      {lines.map((l, i) => (
        <div
          key={i}
          className={cn(
            "px-1",
            l.type === "add" && "bg-success-soft text-success",
            l.type === "del" && "bg-danger-soft text-danger line-through decoration-danger/40",
            l.text.startsWith("## ") && l.type === "same" && "mt-1 font-semibold",
          )}
        >
          <span aria-hidden className="mr-1 select-none opacity-60">{l.type === "add" ? "+" : l.type === "del" ? "−" : " "}</span>
          {l.text.startsWith("## ") ? l.text.slice(3) : l.text || " "}
        </div>
      ))}
    </pre>
  );
}
