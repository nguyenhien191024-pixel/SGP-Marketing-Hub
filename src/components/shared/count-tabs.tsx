"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

/** Tab row with live counts, driven by a URL param so it combines with other filters and saved views. */
export function CountTabs({
  tabs,
  param = "tab",
  defaultKey = "all",
  className,
}: {
  tabs: { key: string; label: string; count: number; hint?: string }[];
  param?: string;
  defaultKey?: string;
  className?: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get(param) ?? defaultKey;
  const href = (key: string) => {
    const next = new URLSearchParams(params.toString());
    if (key === defaultKey) next.delete(param);
    else next.set(param, key);
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  return (
    <nav aria-label="Lọc nhanh" className={cn("scroll-thin -mb-px flex gap-1 overflow-x-auto border-b", className)}>
      {tabs.map((t) => {
        const active = t.key === current;
        return (
          <Link
            key={t.key}
            href={href(t.key)}
            replace
            scroll={false}
            title={t.hint}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2 text-xs font-medium transition-colors",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            <span
              className={cn(
                "min-w-5 rounded-full px-1.5 text-center text-[10px] tabular-nums",
                active ? "bg-primary text-primary-foreground" : t.count > 0 ? "bg-surface-2 text-foreground" : "bg-surface-2 text-muted-foreground/70",
              )}
            >
              {t.count}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
