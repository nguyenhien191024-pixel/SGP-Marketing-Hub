"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import * as Popover from "@radix-ui/react-popover";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Bell, ChevronRight, LogOut, Menu, Moon, Sun } from "lucide-react";
import { labelForPath } from "@/lib/nav";
import { logout } from "@/server/auth";
import { listNotifications, markNotificationsRead } from "@/server/notifications";
import { ROLE_LABELS, type Role } from "@/lib/rbac";
import { formatDateTime } from "@/lib/dates";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { CommandSearch } from "./command-search";
import { Sidebar } from "./sidebar";

type Notification = Awaited<ReturnType<typeof listNotifications>>[number];

export function Topbar({
  user,
  unread,
  pendingApprovals,
}: {
  user: { name: string; email: string; role: Role };
  unread: number;
  pendingApprovals: number;
}) {
  const pathname = usePathname();
  const crumb = labelForPath(pathname);
  const { resolvedTheme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-surface/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/75">
      <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogPrimitive.Trigger asChild>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Mở menu">
            <Menu />
          </Button>
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-64 lg:hidden">
            <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Điều hướng chính</DialogPrimitive.Description>
            <Sidebar pendingApprovals={pendingApprovals} onNavigate={() => setMobileOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1 text-sm md:flex">
        <Link href="/" className="text-muted-foreground hover:text-foreground">SGP</Link>
        {crumb?.group ? (
          <>
            <ChevronRight className="size-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">{crumb.group}</span>
          </>
        ) : null}
        {crumb ? (
          <>
            <ChevronRight className="size-3.5 text-muted-foreground" />
            <span className="truncate font-medium">{crumb.label}</span>
          </>
        ) : null}
      </nav>

      <div className="flex flex-1 justify-center px-2">
        <CommandSearch />
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Đổi giao diện sáng/tối"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <Sun className="hidden dark:block" />
          <Moon className="dark:hidden" />
        </Button>
        <NotificationBell unread={unread} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="ml-1 flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-surface-2" aria-label="Tài khoản">
              <Avatar name={user.name} className="size-7" />
              <span className="hidden text-left leading-tight xl:block">
                <span className="block text-xs font-medium">{user.name}</span>
                <span className="block text-[10px] text-muted-foreground">{ROLE_LABELS[user.role]}</span>
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => logout()}>
              <LogOut /> Đăng xuất
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function NotificationBell({ unread }: { unread: number }) {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [, startTransition] = useTransition();
  return (
    <Popover.Root
      onOpenChange={(open) => {
        if (open) startTransition(async () => setItems(await listNotifications()));
        else if (unread > 0) startTransition(() => markNotificationsRead());
      }}
    >
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Thông báo${unread ? ` (${unread} chưa đọc)` : ""}`} className="relative">
          <Bell />
          {unread > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-accent text-[9px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="z-50 w-80 rounded-lg border bg-surface shadow-lg">
          <div className="border-b px-3 py-2 text-sm font-semibold">Thông báo</div>
          <div className="scroll-thin max-h-96 overflow-y-auto">
            {items === null ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">Đang tải…</p>
            ) : items.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">Chưa có thông báo</p>
            ) : (
              items.map((n) => (
                <Link
                  key={n.id}
                  href={n.link ?? "#"}
                  className="block border-b px-3 py-2.5 last:border-0 hover:bg-surface-2"
                >
                  <p className="flex items-center gap-1.5 text-xs font-medium">
                    {!n.read ? <span className="size-1.5 rounded-full bg-accent" /> : null}
                    {n.title}
                  </p>
                  {n.body ? <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p> : null}
                  <p className="mt-1 text-[10px] text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                </Link>
              ))
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
