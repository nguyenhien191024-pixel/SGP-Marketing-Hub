"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLink, Link2, Loader2, Plus, Trash2 } from "lucide-react";
import type { LookupsClient } from "@/lib/lookups-client";
import { addAttachment, addChecklistItem, addComment, deleteAttachment, deleteChecklistItem, toggleChecklistItem } from "@/server/content";
import { formatDateTime } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { Detail } from "./studio-editor";

function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) =>
    startTransition(async () => {
      const r = await fn();
      if (r.ok) {
        if (r.message) toast.success(r.message);
        after?.();
        router.refresh();
      } else toast.error(r.error);
    });
  return { pending, run };
}

const CHECKLIST_TEMPLATE = [
  "Giá / thời gian / điều kiện hàng đã được Sales/Operation xác nhận",
  "Không dùng từ ngữ cấm (rẻ nhất, bao thuế, bao thông quan…)",
  "Ghi rõ tuyến áp dụng (đặc biệt nội dung thực phẩm)",
  "CTA dẫn tới hành động cụ thể (inbox / form / hotline)",
  "Hình ảnh/case thật đã xin phép sử dụng",
];

export function ChecklistTab({ contentId, items, editable, canToggle }: { contentId: string; items: Detail["checklist"]; editable: boolean; canToggle: boolean }) {
  const [text, setText] = useState("");
  const { pending, run } = useAction();
  const done = items.filter((i) => i.done).length;
  return (
    <Card>
      <CardHeader
        title="Checklist & Subtasks"
        description={items.length ? `${done}/${items.length} hoàn thành` : "Các bước cần làm trước khi duyệt/đăng"}
        action={
          editable && items.length === 0 ? (
            <Button size="sm" variant="outline" disabled={pending} onClick={() => run(async () => {
              for (const t of CHECKLIST_TEMPLATE) {
                const r = await addChecklistItem(contentId, t);
                if (!r.ok) return r;
              }
              return { ok: true, message: "Đã thêm checklist kiểm tra trước khi đăng" };
            })}>Dùng checklist mẫu</Button>
          ) : null
        }
      />
      <CardBody className="space-y-2">
        {items.length > 0 ? (
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full bg-success" style={{ width: `${(done / items.length) * 100}%` }} />
          </div>
        ) : null}
        <ul className="space-y-1">
          {items.map((i) => (
            <li key={i.id} className="group flex items-center gap-2 rounded px-1 py-1 hover:bg-surface-2/60">
              <Checkbox checked={i.done} disabled={!canToggle} aria-label={i.text} onChange={(e) => run(() => toggleChecklistItem(i.id, e.target.checked))} />
              <span className={i.done ? "flex-1 text-sm text-muted-foreground line-through" : "flex-1 text-sm"}>{i.text}</span>
              {editable ? (
                <Button variant="ghost" size="icon-sm" aria-label="Xoá" className="opacity-0 group-hover:opacity-100" onClick={() => run(() => deleteChecklistItem(i.id))}><Trash2 /></Button>
              ) : null}
            </li>
          ))}
        </ul>
        {editable ? (
          <form className="flex gap-2 pt-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run(() => addChecklistItem(contentId, text), () => setText("")); }}>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Thêm việc cần làm…" aria-label="Việc cần làm" />
            <Button type="submit" variant="outline" disabled={pending}><Plus /> Thêm</Button>
          </form>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function CommentsTab({ contentId, comments, lookups }: { contentId: string; comments: Detail["comments"]; lookups: LookupsClient }) {
  const [text, setText] = useState("");
  const { pending, run } = useAction();
  const name = (id: string | null) => lookups.users.find((u) => u.id === id)?.name ?? "Người dùng đã xoá";
  return (
    <Card>
      <CardHeader title="Thảo luận" description="Trao đổi nội bộ về nội dung này. Người phụ trách sẽ nhận thông báo." />
      <CardBody>
        {comments.length === 0 ? <EmptyState title="Chưa có bình luận" /> : (
          <ul className="space-y-4">
            {comments.map((c) => (
              <li key={c.id} className="flex gap-3">
                <Avatar name={name(c.authorId)} className="size-7" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs"><b>{name(c.authorId)}</b> <span className="text-muted-foreground">· {formatDateTime(c.createdAt)}</span></p>
                  <p className="mt-0.5 whitespace-pre-line text-sm">{c.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <form className="mt-4 space-y-2 border-t pt-4" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run(() => addComment(contentId, text), () => setText("")); }}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Viết bình luận…" aria-label="Bình luận" />
          <div className="flex justify-end"><Button type="submit" size="sm" disabled={pending || !text.trim()}>{pending ? <Loader2 className="animate-spin" /> : null} Gửi</Button></div>
        </form>
      </CardBody>
    </Card>
  );
}

const KINDS = { drive: "Google Drive", design: "Design file", footage: "Footage", reference: "Reference", link: "Link" } as const;

export function AttachmentsBlock({ contentId, attachments, editable }: { contentId: string; attachments: Detail["attachments"]; editable: boolean }) {
  const { pending, run } = useAction();
  const [form, setForm] = useState({ label: "", url: "", kind: "drive" });
  return (
    <Card>
      <CardHeader title="Attachments" description="Lưu link (Google Drive, Canva, Figma…) thay vì upload file lớn" />
      <CardBody>
        {attachments.length === 0 ? <p className="text-xs text-muted-foreground">Chưa có tài nguyên đính kèm.</p> : (
          <ul className="divide-y rounded border">
            {attachments.map((a) => (
              <li key={a.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <Link2 className="size-4 text-muted-foreground" />
                <a href={a.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate hover:text-primary hover:underline">{a.label}</a>
                <Badge>{KINDS[a.kind as keyof typeof KINDS] ?? a.kind}</Badge>
                <a href={a.url} target="_blank" rel="noopener noreferrer" aria-label="Mở"><ExternalLink className="size-3.5 text-muted-foreground" /></a>
                {editable ? <Button variant="ghost" size="icon-sm" aria-label="Xoá" onClick={() => confirm("Xoá đính kèm?") && run(() => deleteAttachment(a.id))}><Trash2 /></Button> : null}
              </li>
            ))}
          </ul>
        )}
        {editable ? (
          <form className="mt-3 grid gap-2 md:grid-cols-[1fr_1.5fr_auto_auto]" onSubmit={(e) => { e.preventDefault(); run(() => addAttachment(contentId, form), () => setForm({ label: "", url: "", kind: "drive" })); }}>
            <Input aria-label="Tên" placeholder="Tên tài nguyên" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required />
            <Input aria-label="Link" type="url" placeholder="https://drive.google.com/…" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} required />
            <Select aria-label="Loại" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="w-auto">
              {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Button type="submit" variant="outline" disabled={pending}><Plus /> Thêm</Button>
          </form>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function ActivityTab({ activity, lookups }: { activity: Detail["activity"]; lookups: LookupsClient }) {
  const name = (id: string | null) => lookups.users.find((u) => u.id === id)?.name ?? "Hệ thống";
  return (
    <Card>
      <CardHeader title="Activity Log" description="Mọi thay đổi trên nội dung này" />
      {activity.length === 0 ? <EmptyState title="Chưa có hoạt động" /> : (
        <ol className="divide-y">
          {activity.map((a) => (
            <li key={a.id} className="flex items-start gap-3 px-4 py-2 text-xs">
              <span className="w-32 shrink-0 text-muted-foreground">{formatDateTime(a.createdAt)}</span>
              <span className="w-36 shrink-0 font-medium">{name(a.actorId)}</span>
              <span className="min-w-0 flex-1">{a.summary ?? a.action}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
