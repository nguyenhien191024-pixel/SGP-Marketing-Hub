"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { NAV_ICONS } from "./icons";

export function Sidebar({ pendingApprovals, onNavigate }: { pendingApprovals: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Điều hướng chính" className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2.5 border-b border-white/5 px-4">
        <span className="flex size-8 items-center justify-center rounded-md bg-brand text-[11px] font-bold tracking-wide text-white ring-1 ring-white/10">
          SGP
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-white">Marketing Hub</p>
          <p className="text-[11px] text-sidebar-foreground/70">Saigon Pacific</p>
        </div>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-2.5 py-3">
        {NAV.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = NAV_ICONS[item.icon as keyof typeof NAV_ICONS];
                const active =
                  item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                        active ? "bg-white/10 text-white" : "hover:bg-white/5 hover:text-white",
                        item.phase && !active && "text-sidebar-foreground/55",
                      )}
                    >
                      <Icon className={cn("size-4 shrink-0", active ? "text-sky" : "opacity-80")} />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.href === "/approvals" && pendingApprovals > 0 ? (
                        <span className="rounded-full bg-accent px-1.5 text-[10px] font-semibold text-white">
                          {pendingApprovals}
                        </span>
                      ) : null}
                      {item.phase ? (
                        <span className="rounded border border-white/10 px-1 text-[9px] uppercase tracking-wide text-sidebar-foreground/50">
                          P2
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/5 px-4 py-3 text-[11px] text-sidebar-foreground/50">
        Múi giờ: Asia/Ho_Chi_Minh
      </div>
    </nav>
  );
}
