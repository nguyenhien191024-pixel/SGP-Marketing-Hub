"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { BookMarked, FileText, Layers, Lightbulb, Loader2, Search } from "lucide-react";
import { globalSearch, type SearchHit } from "@/server/search";
import { NAV } from "@/lib/nav";

const TYPE_ICON = { content: FileText, idea: Lightbulb, brand: BookMarked, pillar: Layers };

export function CommandSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const q = query.trim();
    const t = setTimeout(() => {
      if (q.length < 2) {
        setHits([]);
        return;
      }
      startTransition(async () => setHits(await globalSearch(q)));
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  const pages = NAV.flatMap((g) => g.items).filter((i) => !query || i.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-8 w-full max-w-sm items-center gap-2 rounded-md border border-input bg-surface-2/60 px-2.5 text-xs text-muted-foreground hover:bg-surface-2"
        aria-label="Tìm kiếm toàn hệ thống"
      >
        <Search className="size-3.5" />
        <span className="flex-1 text-left">Tìm nội dung, ý tưởng, brand…</span>
        <kbd className="hidden rounded border bg-surface px-1 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </button>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/40" />
          <DialogPrimitive.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border bg-surface shadow-2xl">
            <DialogPrimitive.Title className="sr-only">Tìm kiếm</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Tìm nội dung, ý tưởng, brand knowledge và trang</DialogPrimitive.Description>
            <Command shouldFilter={false} className="flex flex-col">
              <div className="flex items-center gap-2 border-b px-3">
                <Search className="size-4 text-muted-foreground" />
                <Command.Input
                  value={query}
                  onValueChange={setQuery}
                  placeholder="Gõ từ khoá hoặc mã nội dung (VD: SGP-0012)…"
                  className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
                {pending ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : null}
              </div>
              <Command.List className="scroll-thin max-h-[50vh] overflow-y-auto p-1.5">
                <Command.Empty className="px-3 py-6 text-center text-xs text-muted-foreground">
                  {query.trim().length < 2 ? "Nhập ít nhất 2 ký tự" : "Không tìm thấy kết quả"}
                </Command.Empty>
                {hits.length > 0 ? (
                  <Command.Group heading="Kết quả" className="text-xs [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-muted-foreground">
                    {hits.map((h) => {
                      const Icon = TYPE_ICON[h.type];
                      return (
                        <Command.Item
                          key={`${h.type}-${h.id}`}
                          value={`${h.type}-${h.id}`}
                          onSelect={() => go(h.href)}
                          className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-2 text-sm data-[selected=true]:bg-surface-2"
                        >
                          <Icon className="size-4 text-muted-foreground" />
                          <span className="flex-1 truncate">{h.title}</span>
                          {h.subtitle ? <span className="text-xs text-muted-foreground">{h.subtitle}</span> : null}
                        </Command.Item>
                      );
                    })}
                  </Command.Group>
                ) : null}
                {pages.length > 0 ? (
                  <Command.Group heading="Trang" className="text-xs [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-muted-foreground">
                    {pages.slice(0, 8).map((p) => (
                      <Command.Item
                        key={p.href}
                        value={`page-${p.href}`}
                        onSelect={() => go(p.href)}
                        className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-2 text-sm data-[selected=true]:bg-surface-2"
                      >
                        <span className="flex-1">{p.label}</span>
                        {p.phase ? <span className="text-[10px] text-muted-foreground">Phase 2</span> : null}
                      </Command.Item>
                    ))}
                  </Command.Group>
                ) : null}
              </Command.List>
            </Command>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
