"use client";

import { useState } from "react";
import { DndContext, DragOverlay, useDraggable, useDroppable, type DragStartEvent } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import type { ContentRowClient, LookupsClient } from "@/lib/lookups-client";
import { monthGrid, weekdayLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { CreateContentDialog } from "@/components/shared/create-content-dialog";
import { ContentChip } from "./content-chip";
import { useReschedule } from "./use-reschedule";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function MonthView({
  anchor,
  today,
  rows,
  lookups,
  canMove,
  canCreate,
}: {
  anchor: string;
  today: string;
  rows: ContentRowClient[];
  lookups: LookupsClient;
  canMove: boolean;
  canCreate: boolean;
}) {
  const days = monthGrid(anchor);
  const month = anchor.slice(0, 7);
  const { items, sensors, onDragEnd } = useReschedule(rows);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [createDate, setCreateDate] = useState<string | null>(null);
  const active = items.find((r) => r.id === activeId);

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragEnd={(e) => {
        setActiveId(null);
        onDragEnd(e);
      }}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="overflow-hidden rounded-lg border bg-surface">
        <div className="grid grid-cols-7 border-b bg-surface-2/60 text-center text-[11px] font-medium text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1.5">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => (
            <DayCell
              key={day}
              day={day}
              inMonth={day.startsWith(month)}
              isToday={day === today}
              onAdd={canCreate ? () => setCreateDate(day) : undefined}
            >
              {items
                .filter((r) => r.publishDate === day)
                .sort((a, b) => (a.publishTime ?? "99").localeCompare(b.publishTime ?? "99"))
                .map((r) => (
                  <DraggableChip key={r.id} id={r.id} disabled={!canMove || r.status === "published" || r.status === "tracking"}>
                    <ContentChip row={r} lookups={lookups} today={today} dragging={activeId === r.id} />
                  </DraggableChip>
                ))}
            </DayCell>
          ))}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <div className="w-44 rotate-1">
            <ContentChip row={active} lookups={lookups} today={today} dragging />
          </div>
        ) : null}
      </DragOverlay>
      <Legend lookups={lookups} />
      {canCreate ? (
        <CreateContentDialog
          lookups={lookups}
          defaultDate={createDate ?? undefined}
          trigger={null}
          open={createDate !== null}
          onOpenChange={(o) => !o && setCreateDate(null)}
        />
      ) : null}
    </DndContext>
  );
}

function DayCell({
  day,
  inMonth,
  isToday,
  onAdd,
  children,
}: {
  day: string;
  inMonth: boolean;
  isToday: boolean;
  onAdd?: () => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: day });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "group/day min-h-32 border-b border-r p-1.5 [&:nth-child(7n)]:border-r-0",
        !inMonth && "bg-surface-2/40",
        isOver && "bg-primary/5 ring-2 ring-inset ring-primary/40",
      )}
      aria-label={`${weekdayLabel(day)} ${day}`}
    >
      <div className="mb-1 flex items-center justify-between">
        <span
          className={cn(
            "flex size-6 items-center justify-center rounded-full text-xs tabular-nums",
            isToday ? "bg-accent font-semibold text-white" : inMonth ? "text-foreground" : "text-muted-foreground/60",
          )}
        >
          {Number(day.slice(8))}
        </span>
        {onAdd ? (
          <button
            type="button"
            onClick={onAdd}
            className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-surface-2 hover:text-foreground focus-visible:opacity-100 group-hover/day:opacity-100"
            aria-label={`Thêm nội dung ngày ${day}`}
          >
            <Plus className="size-3.5" />
          </button>
        ) : null}
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

export function DraggableChip({ id, disabled, children }: { id: string; disabled?: boolean; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, disabled });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={cn(isDragging && "opacity-30", !disabled && "cursor-grab active:cursor-grabbing")}>
      {children}
    </div>
  );
}

export function Legend({ lookups }: { lookups: LookupsClient }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
      <span className="font-medium">Viền trái = Pillar:</span>
      {lookups.pillars.map((p) => (
        <span key={p.id} className="inline-flex items-center gap-1">
          <span className="inline-block h-2.5 w-1 rounded-sm" style={{ backgroundColor: p.color }} />
          {p.code}. {p.name}
        </span>
      ))}
      <span className="ml-auto">Kéo thả để đổi ngày đăng · Chấm tròn = trạng thái sản xuất</span>
    </div>
  );
}
