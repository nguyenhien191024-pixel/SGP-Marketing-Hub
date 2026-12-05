import { Database } from "lucide-react";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

/**
 * "Nguồn · cập nhật lần cuối" line shown with every block of numbers, so readers always know where
 * a figure comes from and how fresh it is. `mode` says whether it was typed in or synced by API.
 */
export function SourceStamp({
  sources,
  at,
  mode = "manual",
  className,
}: {
  sources: string[];
  at: Date | string | null | undefined;
  mode?: "manual" | "api";
  className?: string;
}) {
  const list = [...new Set(sources.filter(Boolean))];
  if (list.length === 0) return null;
  const shown = list.slice(0, 3).join(" · ") + (list.length > 3 ? ` +${list.length - 3}` : "");
  return (
    <p className={cn("flex flex-wrap items-center gap-x-1.5 font-mono text-[10.5px] uppercase tracking-wide text-muted-foreground", className)} title={list.join("\n")}>
      <Database className="size-3" aria-hidden />
      <span>Nguồn: <span className="normal-case tracking-normal text-foreground/80">{shown}</span></span>
      <span aria-hidden>·</span>
      <span>{mode === "api" ? "Đồng bộ API" : "Nhập tay"} {formatDateTime(at)}</span>
    </p>
  );
}
