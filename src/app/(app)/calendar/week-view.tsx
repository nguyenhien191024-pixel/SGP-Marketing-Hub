"use client";

import { useState } from "react";
import { DndContext, DragOverlay, useDroppable } from "@dnd-kit/core";
import type { ContentRowClient, LookupsClient } from "@/lib/lookups-client";
import { addDays, formatShortDate, weekdayLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ContentChip } from "./content-chip";
import { DraggableChip, Legend } from "./month-view";
import { useReschedule } from "./use-reschedule";

export function WeekView({
  from,
  today,
  rows,
  lookups,
  canMove,
}: {
  from: string;
  today: string;
  rows: ContentRowClient[];
  lookups: LookupsClient;
  canMove: boolean;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const { items, sensors, onDragEnd } = useReschedule(rows);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = items.find((r) => r.id === activeId);

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActiveId(String(e.active.id))}
      onDragEnd={(e) => {
        setActiveId(null);
        onDragEnd(e);
      }}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="scroll-thin overflow-x-auto">
        <div className="grid min-w-[900px] grid-cols-7 gap-2">
          {days.map((day) => (
            <WeekColumn key={day} day={day} isToday={day === today}>
              {items
                .filter((r) => r.publishDate === day)
                .sort((a, b) => (a.publishTime ?? "99").localeCompare(b.publishTime ?? "99"))
                .map((r) => (
                  <DraggableChip key={r.id} id={r.id} disabled={!canMove || r.status === "published" || r.status === "tracking"}>
                    <ContentChip row={r} lookups={lookups} today={today} dragging={activeId === r.id} />
                  </DraggableChip>
                ))}
            </WeekColumn>
          ))}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? <div className="w-40"><ContentChip row={active} lookups={lookups} today={today} dragging /></div> : null}
      </DragOverlay>
      <Legend lookups={lookups} />
    </DndContext>
  );
}

function WeekColumn({ day, isToday, children }: { day: string; isToday: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: day });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex min-h-[60vh] flex-col rounded-lg border bg-surface",
        isOver && "ring-2 ring-primary/40",
        isToday && "border-accent/60",
      )}
    >
      <div className={cn("border-b px-2.5 py-2 text-xs", isToday && "bg-accent/10")}>
        <span className="font-semibold">{weekdayLabel(day)}</span>{" "}
        <span className="text-muted-foreground">{formatShortDate(day)}</span>
      </div>
      <div className="flex-1 space-y-1.5 p-1.5">{children}</div>
    </div>
  );
}
