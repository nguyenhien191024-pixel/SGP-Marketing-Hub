"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Select, inputClass } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type FilterDef = {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  /** When set, the filter has no "all" option and falls back to this value. */
  defaultValue?: string;
};

/** URL-driven filters: every filter is shareable and survives reloads. */
export function FilterBar({
  filters,
  search,
  className,
  children,
}: {
  filters: FilterDef[];
  search?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  useEffect(() => {
    if (!search) return;
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) set("q", q.trim());
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = filters.filter((f) => f.defaultValue === undefined && params.get(f.key)).length + (params.get("q") ? 1 : 0);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)} role="search">
      {search ? (
        <div className="relative w-56">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm kiếm…"
            aria-label="Tìm kiếm"
            className={cn(inputClass, "h-8 pl-8 text-xs")}
          />
        </div>
      ) : null}
      {filters.map((f) => (
        <Select
          key={f.key}
          aria-label={f.label}
          value={params.get(f.key) ?? f.defaultValue ?? ""}
          onChange={(e) => set(f.key, e.target.value)}
          className={cn("h-8 w-auto min-w-32 max-w-56 text-xs", params.get(f.key) && !f.defaultValue && "border-primary/50 bg-primary/5")}
        >
          {f.defaultValue === undefined ? <option value="">{f.label}: Tất cả</option> : null}
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      ))}
      {active > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            const next = new URLSearchParams(params.toString());
            for (const f of filters) if (f.defaultValue === undefined) next.delete(f.key);
            next.delete("q");
            startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
          }}
        >
          <X /> Xoá lọc ({active})
        </Button>
      ) : null}
      {pending ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Đang tải" /> : null}
      {children}
    </div>
  );
}
