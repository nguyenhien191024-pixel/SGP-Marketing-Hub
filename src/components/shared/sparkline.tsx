import { cn } from "@/lib/utils";

/**
 * Single-series sparkline (no axes, no legend — the row/column names the series).
 * 2px line, end-point dot, per-point hover targets wider than the mark.
 * Fewer than 2 real points → "Chưa đủ dữ liệu" instead of a misleading line.
 */
export function Sparkline({
  points,
  color = "var(--primary)",
  width = 96,
  height = 24,
  label,
  className,
}: {
  points: { label: string; value: number | null }[];
  color?: string;
  width?: number;
  height?: number;
  /** Accessible summary, e.g. "Số bài P1 theo tuần" */
  label: string;
  className?: string;
}) {
  const real = points.filter((p) => p.value !== null) as { label: string; value: number }[];
  if (real.length < 2) return <span className={cn("text-[11px] text-muted-foreground", className)}>— Chưa đủ dữ liệu</span>;

  const pad = 3;
  const max = Math.max(...real.map((p) => p.value));
  const min = Math.min(0, ...real.map((p) => p.value));
  const span = max - min || 1;
  const step = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
  const xy = points.map((p, i) => ({ ...p, x: pad + i * step, y: p.value === null ? null : pad + (1 - (p.value - min) / span) * (height - pad * 2) }));

  // Break the line at gaps (null values) rather than interpolating.
  const segments: string[] = [];
  let cur: string[] = [];
  for (const p of xy) {
    if (p.y === null) {
      if (cur.length > 1) segments.push(cur.join(" "));
      cur = [];
    } else cur.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  if (cur.length > 1) segments.push(cur.join(" "));
  const last = [...xy].reverse().find((p) => p.y !== null)!;
  const summary = `${label}: ${real.map((p) => `${p.label} ${p.value.toLocaleString("vi-VN")}`).join(", ")}`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary} className={cn("overflow-visible", className)}>
      {segments.map((pts, i) => (
        <polyline key={i} points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      <circle cx={last.x} cy={last.y!} r={2.5} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
      {xy.map((p, i) => (
        <rect key={i} x={p.x - step / 2} y={0} width={Math.max(step, 6)} height={height} fill="transparent" className="cursor-default">
          <title>{`${p.label}: ${p.value === null ? "chưa có số liệu" : p.value.toLocaleString("vi-VN")}`}</title>
        </rect>
      ))}
    </svg>
  );
}

/** Period-over-period change with an arrow glyph (never colour alone). Neutral ink: a change is not a verdict. */
export function TrendDelta({ current, previous, className }: { current: number; previous: number | null; className?: string }) {
  if (previous === null || previous === 0) {
    return <span className={cn("text-[11px] text-muted-foreground", className)}>— Chưa đủ dữ liệu</span>;
  }
  const pct = ((current - previous) / previous) * 100;
  const arrow = pct > 0 ? "↑" : pct < 0 ? "↓" : "→";
  return (
    <span className={cn("tabular-nums text-xs font-medium", className)} title={`${current.toLocaleString("vi-VN")} so với ${previous.toLocaleString("vi-VN")}`}>
      {arrow} {Math.abs(pct).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%
    </span>
  );
}
