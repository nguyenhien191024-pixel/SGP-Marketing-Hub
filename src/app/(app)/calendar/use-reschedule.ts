"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import type { ContentRowClient } from "@/lib/lookups-client";
import { rescheduleContent } from "@/server/content";
import { formatDate } from "@/lib/dates";

/** Optimistic drag-to-reschedule shared by month and week views. */
export function useReschedule(rows: ContentRowClient[]) {
  const router = useRouter();
  const [items, setItems] = useState(rows);
  const [, startTransition] = useTransition();
  // Reset optimistic state when the server sends fresh rows (derived state, no effect).
  const [prevRows, setPrevRows] = useState(rows);
  if (rows !== prevRows) {
    setPrevRows(rows);
    setItems(rows);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const onDragEnd = (e: DragEndEvent) => {
    const id = String(e.active.id);
    const date = e.over ? String(e.over.id) : null;
    const row = items.find((r) => r.id === id);
    if (!row || !date || row.publishDate === date) return;
    if (row.status === "published" || row.status === "tracking") {
      toast.error("Nội dung đã đăng — không thể đổi ngày.");
      return;
    }
    const before = row.publishDate;
    setItems((prev) => prev.map((r) => (r.id === id ? { ...r, publishDate: date } : r)));
    startTransition(async () => {
      const res = await rescheduleContent(id, date);
      if (!res.ok) {
        setItems((prev) => prev.map((r) => (r.id === id ? { ...r, publishDate: before } : r)));
        toast.error(res.error);
      } else {
        toast.success(`Đã dời sang ${formatDate(date, true)}`);
        router.refresh();
      }
    });
  };

  return { items, sensors, onDragEnd };
}
