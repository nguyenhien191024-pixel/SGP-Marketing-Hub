"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Bookmark, BookmarkPlus, X } from "lucide-react";
import { deleteView, saveView } from "@/server/views";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";

const IGNORED = new Set(["date", "month", "focus"]);

/** Personal saved filters for a page. Stores the current URL query (minus date anchors). */
export function SavedViews({ page, views }: { page: "/calendar" | "/production" | "/ideas"; views: { id: string; name: string; query: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, start] = useTransition();

  const current = new URLSearchParams(params.toString());
  for (const k of [...current.keys()]) if (IGNORED.has(k)) current.delete(k);
  const currentQs = current.toString();
  const keep = new URLSearchParams();
  for (const k of IGNORED) if (params.get(k) && k !== "focus") keep.set(k, params.get(k)!);
  const hrefFor = (q: string) => {
    const merged = new URLSearchParams(q);
    keep.forEach((v, k) => merged.set(k, v));
    return `${pathname}?${merged.toString()}`;
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {views.map((v) => {
        const active = v.query === currentQs;
        return (
          <span key={v.id} className={cn("group inline-flex items-center rounded-full border text-xs", active ? "border-primary bg-primary/10 text-primary dark:text-foreground" : "border-input text-muted-foreground")}>
            <Link href={hrefFor(v.query)} replace scroll={false} className="inline-flex items-center gap-1 py-1 pl-2.5 pr-1 hover:text-foreground">
              <Bookmark className="size-3" />
              {v.name}
            </Link>
            <button
              type="button"
              aria-label={`Xoá bộ lọc ${v.name}`}
              className="rounded-full p-1 opacity-60 hover:bg-surface-2 hover:opacity-100"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteView(v.id);
                  if (r.ok) router.refresh();
                  else toast.error(r.error);
                })
              }
            >
              <X className="size-3" />
            </button>
          </span>
        );
      })}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" disabled={!currentQs} title={currentQs ? "Lưu bộ lọc hiện tại" : "Chọn bộ lọc hoặc tab trước khi lưu"}>
            <BookmarkPlus /> Lưu bộ lọc
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={6} className="z-50 w-64 rounded-lg border bg-surface p-3 shadow-lg">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await saveView({ page, name, query: currentQs });
                if (r.ok) {
                  toast.success(r.message ?? "Đã lưu");
                  setOpen(false);
                  setName("");
                  router.refresh();
                } else toast.error(r.error);
              });
            }}
            className="space-y-2"
          >
            <label htmlFor="view-name" className="text-xs font-medium">Tên bộ lọc</label>
            <Input id="view-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="VD: Video P3 tuyến Mỹ" className="h-8 text-xs" />
            <p className="text-[11px] text-muted-foreground">Chỉ bạn thấy bộ lọc này. Không lưu tháng/ngày đang xem.</p>
            <Button type="submit" size="sm" className="w-full" disabled={pending || !name.trim()}>Lưu</Button>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
