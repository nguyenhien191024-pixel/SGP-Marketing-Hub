"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Download, GanttChart, KanbanSquare, Rows3, Upload, CalendarRange } from "lucide-react";
import type { LookupsClient } from "@/lib/lookups-client";
import { addDays, addMonths, formatDate, monthLabel, startOfWeek } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { CreateContentDialog } from "@/components/shared/create-content-dialog";
import { cn } from "@/lib/utils";
import { ImportDialog } from "./import-dialog";
import { useState } from "react";

const VIEW_TABS = [
  { key: "month", label: "Monthly", icon: CalendarDays },
  { key: "week", label: "Weekly", icon: CalendarRange },
  { key: "table", label: "Table", icon: Rows3 },
  { key: "timeline", label: "Timeline", icon: GanttChart },
];

export function CalendarToolbar({
  view,
  anchor,
  today,
  lookups,
  perms,
}: {
  view: string;
  anchor: string;
  today: string;
  lookups: LookupsClient;
  perms: { create: boolean; import: boolean; export: boolean };
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [importOpen, setImportOpen] = useState(false);

  const href = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    next.delete("month");
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    return `${pathname}?${next.toString()}`;
  };

  const step = view === "week" ? 7 : 0;
  const prev = step ? addDays(anchor, -step) : addMonths(anchor, -1);
  const next = step ? addDays(anchor, step) : addMonths(anchor, 1);
  const label =
    view === "week"
      ? `${formatDate(startOfWeek(anchor))} – ${formatDate(addDays(startOfWeek(anchor), 6))}`
      : monthLabel(anchor);
  const exportQuery = new URLSearchParams(params.toString());
  exportQuery.set("date", anchor);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-md border bg-surface p-0.5" role="tablist" aria-label="Chế độ hiển thị">
          {VIEW_TABS.map((t) => (
            <Link
              key={t.key}
              href={href({ view: t.key })}
              role="tab"
              aria-selected={view === t.key}
              className={cn(
                "flex items-center gap-1.5 rounded px-2.5 py-1 text-xs",
                view === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="size-3.5" /> {t.label}
            </Link>
          ))}
          <Link href="/production" className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground">
            <KanbanSquare className="size-3.5" /> Kanban
          </Link>
        </div>
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon-sm" aria-label="Kỳ trước">
            <Link href={href({ date: prev })}><ChevronLeft /></Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={href({ date: today })}>Hôm nay</Link>
          </Button>
          <Button asChild variant="outline" size="icon-sm" aria-label="Kỳ sau">
            <Link href={href({ date: next })}><ChevronRight /></Link>
          </Button>
          <span className="ml-2 text-sm font-semibold">{label}</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {perms.import || perms.export ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Download /> Import / Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {perms.export ? (
                <>
                  <DropdownMenuItem asChild>
                    <a href={`/api/export/content?format=xlsx&${exportQuery.toString()}`}><Download /> Export Excel (.xlsx)</a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href={`/api/export/content?format=csv&${exportQuery.toString()}`}><Download /> Export CSV</a>
                  </DropdownMenuItem>
                </>
              ) : null}
              {perms.import ? (
                <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                  <Upload /> Import CSV / Excel…
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        {perms.create ? <CreateContentDialog lookups={lookups} /> : null}
      </div>
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
