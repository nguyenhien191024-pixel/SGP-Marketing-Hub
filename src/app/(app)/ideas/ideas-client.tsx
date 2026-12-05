"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRightCircle, ExternalLink, MoreHorizontal, Pencil, Plus, Star, Trash2, Archive } from "lucide-react";
import type { Idea } from "@/lib/db/schema";
import type { Lookups } from "@/lib/data/lookups";
import { IDEA_STATUSES, PRIORITIES } from "@/lib/constants";
import { convertIdea, deleteIdea, saveIdea, setIdeaStatus } from "@/server/ideas";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge, ColorDot } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { EntityFormDialog, type FieldDef } from "@/components/shared/entity-form";
import { PriorityMark } from "@/components/shared/content-bits";
import { cn, isSafeUrl } from "@/lib/utils";

function ideaFields(lookups: Lookups): FieldDef[] {
  return [
    { name: "title", label: "Ý tưởng", required: true, wide: true, placeholder: "VD: So sánh chi phí gửi 10kg Mỹ đường bay vs đường biển" },
    { name: "hook", label: "Hook", wide: true },
    { name: "concept", label: "Concept / cách triển khai", type: "textarea" },
    { name: "insight", label: "Customer Insight", type: "textarea", rows: 2 },
    { name: "pillarId", label: "Pillar", type: "select", options: lookups.pillars.map((p) => ({ value: p.id, label: `${p.code}. ${p.name}` })) },
    {
      name: "angleId",
      label: "Angle",
      type: "select",
      options: lookups.angles.map((a) => ({ value: a.id, label: `${lookups.pillars.find((p) => p.id === a.pillarId)?.code ?? ""} · ${a.name}` })),
    },
    { name: "trendingFormat", label: "Trending format" },
    { name: "referenceUrl", label: "Link tham khảo", type: "url", placeholder: "https://…" },
    { name: "platforms", label: "Nền tảng", type: "chips", options: lookups.platforms.filter((p) => p.active).map((p) => ({ value: p.key, label: p.name })) },
    { name: "markets", label: "Thị trường", type: "chips", options: lookups.markets.map((m) => ({ value: m.key, label: m.name })) },
    { name: "priority", label: "Ưu tiên", type: "select", required: true, options: PRIORITIES.map((p) => ({ value: p.key, label: p.label })) },
    { name: "status", label: "Trạng thái", type: "select", required: true, options: Object.entries(IDEA_STATUSES).filter(([k]) => k !== "converted").map(([value, label]) => ({ value, label })) },
    { name: "tags", label: "Tags", type: "tags", wide: true },
    { name: "notes", label: "Ghi chú", type: "textarea", rows: 2 },
  ];
}

export function NewIdeaButton({ lookups }: { lookups: Lookups }) {
  return (
    <EntityFormDialog
      title="Thêm ý tưởng"
      fields={ideaFields(lookups)}
      initial={{ priority: "medium", status: "new", platforms: ["facebook"] }}
      submit={(v) => saveIdea(null, v)}
      trigger={<Button size="sm"><Plus /> Thêm ý tưởng</Button>}
    />
  );
}

export function IdeaCard({ idea, lookups, editable, canConvert, focused }: { idea: Idea; lookups: Lookups; editable: boolean; canConvert: boolean; focused: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();
  const [convertOpen, setConvertOpen] = useState(false);
  const pillar = lookups.pillars.find((p) => p.id === idea.pillarId);
  const angle = lookups.angles.find((a) => a.id === idea.angleId);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: "center" });
  }, [focused]);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Đã cập nhật");
        router.refresh();
      } else toast.error(res.error);
    });

  return (
    <Card ref={ref} className={cn("flex flex-col p-4", focused && "ring-2 ring-primary/50", pending && "opacity-60")}>
      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        {pillar ? <span className="inline-flex items-center gap-1"><ColorDot color={pillar.color} />{pillar.code}</span> : <span>Chưa gắn pillar</span>}
        {angle ? <span className="truncate">· {angle.name}</span> : null}
        <span className="ml-auto"><PriorityMark value={idea.priority} withLabel /></span>
      </div>
      <h3 className="mt-1.5 text-sm font-semibold leading-snug">{idea.title}</h3>
      {idea.hook ? <p className="mt-1 text-xs italic text-muted-foreground">“{idea.hook}”</p> : null}
      {idea.concept ? <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs">{idea.concept}</p> : null}
      <div className="mt-3 flex flex-wrap gap-1">
        <Badge tone={idea.status === "shortlisted" ? "brand" : idea.status === "converted" ? "success" : "muted"}>{IDEA_STATUSES[idea.status as keyof typeof IDEA_STATUSES] ?? idea.status}</Badge>
        {idea.markets.map((m) => <Badge key={m} tone="muted">{lookups.markets.find((x) => x.key === m)?.name ?? m}</Badge>)}
        {idea.tags.map((t) => <Badge key={t} tone="neutral">#{t}</Badge>)}
      </div>
      <div className="mt-auto flex items-center gap-2 pt-3">
        {idea.contentId ? (
          <Link href={`/studio/${idea.contentId}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><ArrowRightCircle className="size-3.5" /> Mở nội dung</Link>
        ) : canConvert ? (
          <Button size="sm" variant="outline" onClick={() => setConvertOpen(true)}><ArrowRightCircle /> Chuyển thành nội dung</Button>
        ) : null}
        {idea.referenceUrl && isSafeUrl(idea.referenceUrl) ? (
          <a href={idea.referenceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ExternalLink className="size-3" /> Ref</a>
        ) : null}
        {editable ? (
          <div className="ml-auto flex items-center">
            <EntityFormDialog
              title="Sửa ý tưởng"
              fields={ideaFields(lookups)}
              initial={idea as unknown as Record<string, unknown>}
              submit={(v) => saveIdea(idea.id, { ...v, status: idea.status === "converted" ? "converted" : v.status })}
              trigger={<Button size="icon" variant="ghost" aria-label="Sửa"><Pencil /></Button>}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="Thêm thao tác"><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent>
                {idea.status !== "converted" ? (
                  <>
                    <DropdownMenuItem onSelect={() => run(() => setIdeaStatus(idea.id, idea.status === "shortlisted" ? "new" : "shortlisted"))}><Star /> {idea.status === "shortlisted" ? "Bỏ chọn" : "Shortlist"}</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => run(() => setIdeaStatus(idea.id, "archived"))}><Archive /> Lưu trữ</DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                <DropdownMenuItem danger onSelect={() => { if (confirm("Xoá ý tưởng này?")) run(() => deleteIdea(idea.id)); }}><Trash2 /> Xoá</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>
      <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
        <DialogContent title="Chuyển thành nội dung" description="Tạo nội dung trạng thái Planned, giữ nguyên pillar, angle, hook, thị trường." size="sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const date = String(new FormData(e.currentTarget).get("publishDate") ?? "");
              start(async () => {
                const res = await convertIdea(idea.id, date);
                if (!res.ok) return void toast.error(res.error);
                toast.success(res.message ?? "Đã tạo");
                setConvertOpen(false);
                router.push(`/studio/${res.data.contentId}`);
              });
            }}
          >
            <Field label="Ngày đăng dự kiến (tuỳ chọn)" htmlFor={`pd-${idea.id}`}>
              <Input id={`pd-${idea.id}`} name="publishDate" type="date" />
            </Field>
            <DialogFooter>
              <Button type="submit" disabled={pending}>Tạo & mở Studio</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
