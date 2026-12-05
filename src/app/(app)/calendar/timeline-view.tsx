"use client";

import Link from "next/link";
import type { ContentRowClient, LookupsClient } from "@/lib/lookups-client";
import { addDays, diffDays, weekdayLabel } from "@/lib/dates";
import { cn, contentCode } from "@/lib/utils";
import { EmptyState } from "@/components/ui/feedback";

/** Production timeline: bar from start date → publish date (deadline marked). */
export function TimelineView({
  from,
  to,
  today,
  rows,
  lookups,
}: {
  from: string;
  to: string;
  today: string;
  rows: ContentRowClient[];
  lookups: LookupsClient;
}) {
  const total = diffDays(to, from) + 1;
  const days = Array.from({ length: total }, (_, i) => addDays(from, i));
  const items = rows.filter((r) => r.publishDate);
  if (items.length === 0) {
    return <div className="rounded-lg border bg-surface"><EmptyState title="Không có nội dung có ngày đăng trong tháng" /></div>;
  }
  const col = (d: string) => Math.min(Math.max(diffDays(d, from), 0), total - 1);
  return (
    <div className="scroll-thin overflow-x-auto rounded-lg border bg-surface">
      <div className="min-w-[1100px]">
        <div className="grid border-b bg-surface-2/60 text-[10px] text-muted-foreground" style={{ gridTemplateColumns: `260px repeat(${total}, minmax(0,1fr))` }}>
          <div className="px-3 py-1.5 font-medium">Nội dung</div>
          {days.map((d) => (
            <div key={d} className={cn("py-1.5 text-center", d === today && "bg-accent/15 font-semibold text-foreground", (weekdayLabel(d) === "CN" || weekdayLabel(d) === "T7") && "bg-surface-2")}>
              {Number(d.slice(8))}
            </div>
          ))}
        </div>
        {items.map((r) => {
          const pillar = lookups.pillars.find((p) => p.id === r.pillarId);
          const status = lookups.statuses.find((s) => s.key === r.status);
          const start = r.startDate && r.startDate < r.publishDate! ? r.startDate : r.publishDate!;
          const s = col(start);
          const e = col(r.publishDate!);
          const deadlineCol = r.deadline && r.deadline >= from && r.deadline <= to ? col(r.deadline) : null;
          return (
            <div key={r.id} className="grid items-center border-b last:border-0 hover:bg-surface-2/40" style={{ gridTemplateColumns: `260px repeat(${total}, minmax(0,1fr))` }}>
              <Link href={`/studio/${r.id}`} className="truncate px-3 py-2 text-xs hover:text-primary" title={r.title}>
                <span className="mr-1 font-mono text-[10px] text-muted-foreground">{contentCode(r.seq)}</span>
                {r.title}
              </Link>
              <div className="relative h-7" style={{ gridColumn: `${2} / span ${total}` }}>
                <div
                  className="absolute top-1.5 h-4 rounded"
                  style={{
                    left: `${(s / total) * 100}%`,
                    width: `${((e - s + 1) / total) * 100}%`,
                    backgroundColor: `color-mix(in oklab, ${pillar?.color ?? "#64748b"} 25%, transparent)`,
                    borderLeft: `3px solid ${pillar?.color ?? "#64748b"}`,
                  }}
                  title={`${status?.label ?? r.status} · ${start} → ${r.publishDate}`}
                >
                  <span className="absolute right-1 top-1/2 size-2 -translate-y-1/2 rounded-full" style={{ backgroundColor: status?.color }} />
                </div>
                {deadlineCol !== null ? (
                  <div className="absolute top-0.5 h-6 w-0.5 bg-danger" style={{ left: `${((deadlineCol + 0.5) / total) * 100}%` }} title={`Deadline ${r.deadline}`} />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">Thanh: từ ngày bắt đầu đến ngày đăng · Vạch đỏ: deadline sản xuất · Chấm: trạng thái</p>
    </div>
  );
}
