"use client";

import Link from "next/link";
import type { ContentRowClient, LookupsClient } from "@/lib/lookups-client";
import { cn, contentCode } from "@/lib/utils";
import { AlertTriangle, BadgeCheck, Clock } from "lucide-react";

export function ContentChip({
  row,
  lookups,
  today,
  dragging,
  compact,
}: {
  row: ContentRowClient;
  lookups: LookupsClient;
  today: string;
  dragging?: boolean;
  compact?: boolean;
}) {
  const pillar = lookups.pillars.find((p) => p.id === row.pillarId);
  const status = lookups.statuses.find((s) => s.key === row.status);
  const published = row.status === "published" || row.status === "tracking";
  const late = !published && row.publishDate !== null && row.publishDate < today;
  return (
    <Link
      href={`/studio/${row.id}`}
      draggable={false}
      onClick={(e) => dragging && e.preventDefault()}
      className={cn(
        "group block rounded border-l-[3px] bg-surface px-1.5 py-1 text-[11px] leading-tight shadow-xs ring-1 ring-border hover:ring-primary/40",
        dragging && "shadow-lg ring-primary",
        published && "opacity-75",
      )}
      style={{ borderLeftColor: pillar?.color ?? "var(--input)" }}
      title={`${contentCode(row.seq)} · ${row.title}\n${status?.label ?? row.status}${row.publishTime ? " · " + row.publishTime : ""}`}
    >
      <div className="flex items-center gap-1 text-muted-foreground">
        {row.publishTime ? (
          <span className="inline-flex items-center gap-0.5 tabular-nums">
            <Clock className="size-2.5" />
            {row.publishTime}
          </span>
        ) : null}
        <span className="truncate">{row.format ?? ""}</span>
        <span className="ml-auto flex items-center gap-0.5">
          {row.approvalStatus === "approved" ? <BadgeCheck className="size-3 text-success" aria-label="Đã duyệt" /> : null}
          {late ? <AlertTriangle className="size-3 text-danger" aria-label="Quá hạn" /> : null}
          <span className="size-1.5 rounded-full" style={{ backgroundColor: status?.color }} aria-hidden />
        </span>
      </div>
      <p className={cn("mt-0.5 font-medium text-foreground", compact ? "line-clamp-1" : "line-clamp-2")}>{row.title}</p>
    </Link>
  );
}
