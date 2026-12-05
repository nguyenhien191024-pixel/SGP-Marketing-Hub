import { cn, initials } from "@/lib/utils";

const PALETTE = ["#0b3a74", "#1fa3dc", "#f58220", "#15803d", "#8b5cf6", "#0f766e", "#be185d", "#4f46e5"];

export function Avatar({ name, className, title }: { name: string | null | undefined; className?: string; title?: string }) {
  if (!name) {
    return (
      <span className={cn("inline-flex size-6 items-center justify-center rounded-full border border-dashed text-[10px] text-muted-foreground", className)} title="Chưa giao">
        ?
      </span>
    );
  }
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      title={title ?? name}
      className={cn("inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white", className)}
      style={{ backgroundColor: PALETTE[hash % PALETTE.length] }}
    >
      {initials(name)}
    </span>
  );
}
