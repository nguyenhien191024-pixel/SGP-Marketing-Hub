import { ColorDot } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Bullet chart: bar = actual share, tick = planned share. Plain HTML, no chart lib. */
export function PillarBullets({
  rows,
  total,
  unassigned,
}: {
  rows: { id: string; label: string; name: string; color: string; target: number; actual: number; count: number }[];
  total: number;
  unassigned: number;
}) {
  const scale = Math.max(50, ...rows.map((r) => Math.max(r.actual, r.target))) + 5;
  return (
    <div>
      <div className="space-y-3">
        {rows.map((r) => {
          const gap = r.actual - r.target;
          return (
            <div key={r.id} className="grid grid-cols-[minmax(0,14rem)_1fr_7rem] items-center gap-3 text-xs" title={`${r.label}. ${r.name}: thực tế ${r.actual}% (${r.count} bài) — kế hoạch ${r.target}%`}>
              <span className="flex min-w-0 items-center gap-1.5">
                <ColorDot color={r.color} />
                <span className="truncate"><span className="font-medium">{r.label}</span> {r.name}</span>
              </span>
              <div className="relative h-4 rounded bg-surface-2">
                <div className="absolute inset-y-0.5 left-0 rounded-r" style={{ width: `${(r.actual / scale) * 100}%`, backgroundColor: r.color }} />
                <div className="absolute -inset-y-0.5 w-0.5 rounded bg-foreground" style={{ left: `${(r.target / scale) * 100}%` }} aria-hidden />
              </div>
              <span className="text-right tabular-nums">
                {r.actual}% <span className="text-muted-foreground">/ {r.target}%</span>
                {total > 0 && Math.abs(gap) >= 10 ? (
                  <span className={cn("ml-1 font-medium", gap > 0 ? "text-warning" : "text-info")}>{gap > 0 ? "▲" : "▼"}</span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">
        {total} nội dung trong kỳ{unassigned ? ` · ${unassigned} chưa gắn pillar` : ""}. ▲/▼: lệch ≥ 10 điểm % so với kế hoạch.
      </p>
    </div>
  );
}
