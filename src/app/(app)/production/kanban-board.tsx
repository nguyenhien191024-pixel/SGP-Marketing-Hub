"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
} from "@dnd-kit/core";
import { AlertTriangle, CalendarClock, Lock } from "lucide-react";
import type { ContentRowClient, LookupsClient } from "@/lib/lookups-client";
import { moveContent } from "@/server/content";
import { formatShortDate } from "@/lib/dates";
import { isOverdue } from "@/lib/workflow";
import { cn, contentCode } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { ColorDot } from "@/components/ui/badge";
import { ApprovalBadge, PriorityMark, VerifyFlag } from "@/components/shared/content-bits";

export function KanbanBoard({ rows, lookups, today, canMove }: { rows: ContentRowClient[]; lookups: LookupsClient; today: string; canMove: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(rows);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  // Reset optimistic state when the server sends fresh rows (derived state, no effect).
  const [prevRows, setPrevRows] = useState(rows);
  if (rows !== prevRows) {
    setPrevRows(rows);
    setItems(rows);
  }
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const statuses = [...lookups.statuses].sort((a, b) => a.sortOrder - b.sortOrder);
  const active = items.find((i) => i.id === activeId);

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActiveId(String(e.active.id))}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={(e) => {
        setActiveId(null);
        const id = String(e.active.id);
        const target = e.over ? String(e.over.id) : null;
        const row = items.find((r) => r.id === id);
        if (!row || !target || row.status === target) return;
        const def = statuses.find((s) => s.key === target);
        if (target === "approved") {
          toast.error("Chỉ chuyển sang Approved bằng cách phê duyệt trong Approval Center.");
          return;
        }
        if (def?.requiresApproval && row.approvalStatus !== "approved") {
          toast.error(`Chưa được phê duyệt — không thể chuyển sang "${def.label}".`);
          return;
        }
        const before = row.status;
        setItems((prev) => prev.map((r) => (r.id === id ? { ...r, status: target } : r)));
        startTransition(async () => {
          const res = await moveContent(id, target);
          if (!res.ok) {
            setItems((prev) => prev.map((r) => (r.id === id ? { ...r, status: before } : r)));
            toast.error(res.error);
          } else {
            toast.success(res.message ?? `→ ${def?.label}`);
            router.refresh();
          }
        });
      }}
    >
      <div className="scroll-thin -mx-4 overflow-x-auto px-4 pb-4 lg:-mx-8 lg:px-8">
        <div className="flex gap-3">
          {statuses.map((s) => {
            const col = items.filter((r) => r.status === s.key);
            return (
              <Column key={s.key} id={s.key} label={s.label} color={s.color} count={col.length} locked={s.requiresApproval}>
                {col.map((r) => (
                  <DraggableCard key={r.id} id={r.id} disabled={!canMove}>
                    <KanbanCard row={r} lookups={lookups} today={today} />
                  </DraggableCard>
                ))}
              </Column>
            );
          })}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>{active ? <div className="w-64 rotate-1"><KanbanCard row={active} lookups={lookups} today={today} /></div> : null}</DragOverlay>
    </DndContext>
  );
}

function Column({ id, label, color, count, locked, children }: { id: string; label: string; color: string; count: number; locked: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section ref={setNodeRef} aria-label={label} className={cn("flex w-72 shrink-0 flex-col rounded-lg border bg-surface-2/50", isOver && "ring-2 ring-primary/50")}>
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <ColorDot color={color} />
        <h2 className="flex-1 truncate text-xs font-semibold">{label}</h2>
        {locked ? <span title="Yêu cầu nội dung đã được phê duyệt"><Lock className="size-3 text-muted-foreground" /></span> : null}
        <span className="rounded-full bg-surface px-1.5 text-[11px] tabular-nums text-muted-foreground">{count}</span>
      </header>
      <div className="flex min-h-[55vh] flex-col gap-2 p-2">{children}</div>
    </section>
  );
}

function DraggableCard({ id, disabled, children }: { id: string; disabled: boolean; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, disabled });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={cn(isDragging && "opacity-30", !disabled && "cursor-grab active:cursor-grabbing")}>
      {children}
    </div>
  );
}

function KanbanCard({ row, lookups, today }: { row: ContentRowClient; lookups: LookupsClient; today: string }) {
  const pillar = lookups.pillars.find((p) => p.id === row.pillarId);
  const overdue = isOverdue(row, today, lookups.statuses);
  const people = [row.assigneeId, row.designerId, row.editorId].filter(Boolean).map((id) => lookups.users.find((u) => u.id === id)?.name);
  return (
    <article className={cn("rounded-md border bg-surface p-2.5 text-xs shadow-xs", overdue && "border-danger/50")}>
      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <span className="font-mono">{contentCode(row.seq)}</span>
        {pillar ? <span className="inline-flex items-center gap-1"><ColorDot color={pillar.color} />{pillar.code}</span> : null}
        <span>{row.format}</span>
        <span className="ml-auto"><PriorityMark value={row.priority} /></span>
      </div>
      <Link href={`/studio/${row.id}`} className="mt-1 block text-[13px] font-medium leading-snug hover:text-primary hover:underline" draggable={false}>
        {row.title}
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <ApprovalBadge value={row.approvalStatus} />
        <VerifyFlag note={row.verificationNote} />
        {overdue ? <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-danger"><AlertTriangle className="size-3" /> Quá hạn</span> : null}
      </div>
      <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <CalendarClock className="size-3" />
          {row.deadline ? `DL ${formatShortDate(row.deadline)} · ` : ""}Đăng {formatShortDate(row.publishDate)}
        </span>
        <span className="flex -space-x-1">
          {people.length ? people.map((n, i) => <Avatar key={i} name={n} className="size-5 ring-2 ring-surface" />) : <Avatar name={null} className="size-5" />}
        </span>
      </div>
    </article>
  );
}
