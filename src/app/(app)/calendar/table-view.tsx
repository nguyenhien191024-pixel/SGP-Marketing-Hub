"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Copy, ExternalLink, MoreHorizontal, Archive, Loader2 } from "lucide-react";
import type { ContentRowClient, LookupsClient } from "@/lib/lookups-client";
import { bulkContentAction, duplicateContent, archiveContent } from "@/server/content";
import { formatShortDate } from "@/lib/dates";
import { PRIORITIES } from "@/lib/constants";
import { cn, contentCode } from "@/lib/utils";
import { Checkbox, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/feedback";
import { ColorDot, HexBadge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { ApprovalBadge, PriorityMark, VerifyFlag } from "@/components/shared/content-bits";

type SortKey = "seq" | "title" | "publishDate" | "deadline" | "status" | "priority" | "pillar";
const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export function TableView({
  rows,
  lookups,
  today,
  perms,
}: {
  rows: ContentRowClient[];
  lookups: LookupsClient;
  today: string;
  perms: { edit: boolean; move: boolean; delete: boolean; create: boolean };
}) {
  const router = useRouter();
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "publishDate", dir: 1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  const pillarById = useMemo(() => new Map(lookups.pillars.map((p) => [p.id, p])), [lookups.pillars]);
  const statusOrder = useMemo(() => new Map(lookups.statuses.map((s) => [s.key, s.sortOrder])), [lookups.statuses]);

  const sorted = useMemo(() => {
    const val = (r: ContentRowClient): string | number => {
      switch (sort.key) {
        case "seq": return r.seq;
        case "title": return r.title.toLowerCase();
        case "publishDate": return `${r.publishDate ?? "9999"} ${r.publishTime ?? ""}`;
        case "deadline": return r.deadline ?? "9999";
        case "status": return statusOrder.get(r.status) ?? 999;
        case "priority": return PRIORITY_RANK[r.priority] ?? 9;
        case "pillar": return pillarById.get(r.pillarId ?? "")?.code ?? "zz";
      }
    };
    return [...rows].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, sort, statusOrder, pillarById]);

  const allSelected = rows.length > 0 && selected.size === rows.length;
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const runBulk = (action: string, value?: string) => {
    if (!value && (action === "status" || action === "priority")) return;
    if (action === "archive" && !confirm(`Lưu trữ ${selected.size} nội dung? Nội dung sẽ biến mất khỏi lịch.`)) return;
    startTransition(async () => {
      const res = await bulkContentAction({ ids: [...selected], action, value });
      if (res.ok) {
        toast.success(res.message);
        setSelected(new Set());
        router.refresh();
      } else toast.error(res.error);
    });
  };


  if (rows.length === 0) {
    return (
      <div className="rounded-lg border bg-surface">
        <EmptyState title="Không có nội dung phù hợp" description="Thử đổi bộ lọc hoặc chuyển sang tháng khác." />
      </div>
    );
  }

  return (
    <div>
      {selected.size > 0 ? (
        <div className="sticky top-14 z-20 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-surface px-3 py-2 shadow-sm">
          <span className="text-sm font-medium">Đã chọn {selected.size}</span>
          {perms.move ? (
            <Select className="h-8 w-auto text-xs" value="" onChange={(e) => runBulk("status", e.target.value)} aria-label="Đổi trạng thái">
              <option value="">Đổi trạng thái…</option>
              {lookups.statuses.filter((s) => s.key !== "approved").map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </Select>
          ) : null}
          {perms.edit ? (
            <>
              <Select className="h-8 w-auto text-xs" value="" onChange={(e) => runBulk("assignee", e.target.value)} aria-label="Giao cho">
                <option value="">Giao cho…</option>
                {lookups.users.filter((u) => u.active).map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </Select>
              <Select className="h-8 w-auto text-xs" value="" onChange={(e) => runBulk("priority", e.target.value)} aria-label="Ưu tiên">
                <option value="">Ưu tiên…</option>
                {PRIORITIES.map((p) => (
                  <option key={p.key} value={p.key}>{p.label}</option>
                ))}
              </Select>
            </>
          ) : null}
          {perms.create ? (
            <Button variant="outline" size="sm" onClick={() => runBulk("duplicate")}><Copy /> Nhân bản</Button>
          ) : null}
          {perms.delete ? (
            <Button variant="outline" size="sm" className="text-danger" onClick={() => runBulk("archive")}><Archive /> Lưu trữ</Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>Bỏ chọn</Button>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        </div>
      ) : null}
      <div className="scroll-thin overflow-x-auto rounded-lg border bg-surface">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="border-b bg-surface-2/60">
            <tr>
              <th className="w-9 px-3">
                <Checkbox
                  aria-label="Chọn tất cả"
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
                />
              </th>
              <Th sort={sort} setSort={setSort} k="seq">ID</Th>
              <Th sort={sort} setSort={setSort} k="title" className="min-w-72">Nội dung</Th>
              <Th sort={sort} setSort={setSort} k="pillar">Pillar</Th>
              <Th sort={sort} setSort={setSort}>Format</Th>
              <Th sort={sort} setSort={setSort}>Nền tảng</Th>
              <Th sort={sort} setSort={setSort} k="publishDate">Ngày đăng</Th>
              <Th sort={sort} setSort={setSort} k="deadline">Deadline</Th>
              <Th sort={sort} setSort={setSort}>Phụ trách</Th>
              <Th sort={sort} setSort={setSort} k="status">Trạng thái</Th>
              <Th sort={sort} setSort={setSort} k="priority">Ưu tiên</Th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {sorted.map((r) => {
              const pillar = r.pillarId ? pillarById.get(r.pillarId) : null;
              const status = lookups.statuses.find((s) => s.key === r.status);
              const done = status?.isDone;
              const lateDeadline = !done && r.deadline && r.deadline < today;
              const latePublish = r.status !== "published" && r.status !== "tracking" && r.publishDate && r.publishDate < today;
              return (
                <tr key={r.id} className={cn("hover:bg-surface-2/50", selected.has(r.id) && "bg-primary/5")}>
                  <td className="px-3">
                    <Checkbox aria-label={`Chọn ${r.title}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-muted-foreground">{contentCode(r.seq)}</td>
                  <td className="px-3 py-2">
                    <Link href={`/studio/${r.id}`} className="font-medium hover:text-primary hover:underline">{r.title}</Link>
                    <div className="mt-0.5 flex items-center gap-2">
                      <ApprovalBadge value={r.approvalStatus} />
                      <VerifyFlag note={r.verificationNote} />
                      {r.hook ? <span className="line-clamp-1 text-xs text-muted-foreground">{r.hook}</span> : null}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {pillar ? (
                      <span className="inline-flex items-center gap-1 text-xs" title={pillar.name}><ColorDot color={pillar.color} />{pillar.code}</span>
                    ) : <span className="text-xs text-muted-foreground">—</span>}
                  </td>
                  <td className="px-3 py-2 text-xs">{r.format ?? "—"}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {r.platforms.map((p) => lookups.platforms.find((x) => x.key === p)?.name ?? p).join(", ") || "—"}
                  </td>
                  <td className={cn("whitespace-nowrap px-3 py-2 text-xs tabular-nums", latePublish && "font-medium text-danger")}>
                    {r.publishDate ? `${formatShortDate(r.publishDate)} ${r.publishTime ?? ""}` : <span className="text-muted-foreground">Chưa lên lịch</span>}
                  </td>
                  <td className={cn("whitespace-nowrap px-3 py-2 text-xs tabular-nums", lateDeadline && "font-medium text-danger")}>
                    {formatShortDate(r.deadline)}
                  </td>
                  <td className="px-3 py-2"><Avatar name={lookups.users.find((u) => u.id === r.assigneeId)?.name} /></td>
                  <td className="px-3 py-2"><HexBadge color={status?.color ?? "#64748b"}>{status?.label ?? r.status}</HexBadge></td>
                  <td className="px-3 py-2"><PriorityMark value={r.priority} withLabel /></td>
                  <td className="px-2">
                    <RowMenu row={r} perms={perms} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{rows.length} nội dung · bao gồm nội dung chưa lên lịch</p>
    </div>
  );
}

function RowMenu({ row, perms }: { row: ContentRowClient; perms: { create: boolean; delete: boolean } }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Thao tác"><MoreHorizontal /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem asChild><Link href={`/studio/${row.id}`}><ExternalLink /> Mở trong Studio</Link></DropdownMenuItem>
        {perms.create ? (
          <DropdownMenuItem
            onSelect={() =>
              startTransition(async () => {
                const r = await duplicateContent(row.id);
                if (r.ok) {
                  toast.success(r.message);
                  router.refresh();
                } else toast.error(r.error);
              })
            }
          >
            <Copy /> Nhân bản
          </DropdownMenuItem>
        ) : null}
        {perms.delete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              danger
              onSelect={() => {
                if (!confirm(`Lưu trữ "${row.title}"?`)) return;
                startTransition(async () => {
                  const r = await archiveContent(row.id);
                  if (r.ok) {
                    toast.success(r.message);
                    router.refresh();
                  } else toast.error(r.error);
                });
              }}
            >
              <Archive /> Lưu trữ
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Th({
  k,
  children,
  className,
  sort,
  setSort,
}: {
  k?: SortKey;
  children: React.ReactNode;
  className?: string;
  sort: { key: SortKey; dir: 1 | -1 };
  setSort: React.Dispatch<React.SetStateAction<{ key: SortKey; dir: 1 | -1 }>>;
}) {
  return (
    <th scope="col" className={cn("whitespace-nowrap px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground", className)}>
      {k ? (
        <button
          type="button"
          className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-foreground"
          onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : 1 }))}
          aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
        >
          {children}
          {sort.key === k ? sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null}
        </button>
      ) : (
        children
      )}
    </th>
  );
}
