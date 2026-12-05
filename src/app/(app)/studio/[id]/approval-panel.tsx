"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BadgeCheck, Clock, Loader2, Send, XCircle, RotateCcw } from "lucide-react";
import type { LookupsClient } from "@/lib/lookups-client";
import { decideApproval, requestApproval } from "@/server/content";
import { formatDateTime } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { Detail } from "./studio-editor";

export function RequestApprovalDialog({ contentId, lookups, beforeOpen }: { contentId: string; lookups: LookupsClient; beforeOpen?: () => Promise<void> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const reviewers = lookups.users.filter((u) => u.active && ["reviewer", "marketing_manager", "admin"].includes(u.role));
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o && beforeOpen) void beforeOpen();
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm"><Send /> Gửi duyệt</Button>
      </DialogTrigger>
      <DialogContent title="Gửi yêu cầu phê duyệt" description="Hệ thống lưu một phiên bản (snapshot) để Reviewer duyệt đúng nội dung này." size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(async () => {
              const res = await requestApproval({
                contentId,
                stage: fd.get("stage"),
                reviewerId: fd.get("reviewerId") || null,
                message: String(fd.get("message") ?? ""),
              });
              if (res.ok) {
                toast.success(res.message);
                setOpen(false);
                router.refresh();
              } else toast.error(res.error);
            });
          }}
          className="space-y-4"
        >
          <Field label="Vòng duyệt" htmlFor="stage">
            <Select id="stage" name="stage" defaultValue="internal">
              <option value="internal">Internal Review</option>
              <option value="client">Client Review</option>
            </Select>
          </Field>
          <Field label="Reviewer" htmlFor="reviewerId" hint="Để trống: gửi tới tất cả Reviewer / Manager">
            <Select id="reviewerId" name="reviewerId" defaultValue="">
              <option value="">Bất kỳ Reviewer / Manager</option>
              {reviewers.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </Field>
          <Field label="Lời nhắn" htmlFor="message">
            <Textarea id="message" name="message" rows={3} placeholder="Điểm cần reviewer chú ý, thông tin đã xác minh với Sales/Ops…" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Huỷ</Button>
            <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Send />} Gửi duyệt</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DecisionForm({ requestId, onDone }: { requestId: string; onDone?: () => void }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const decide = (decision: "approved" | "changes_requested" | "rejected") =>
    startTransition(async () => {
      const res = await decideApproval({ requestId, decision, note });
      if (res.ok) {
        toast.success(res.message);
        setNote("");
        onDone?.();
        router.refresh();
      } else toast.error(res.error);
    });
  return (
    <div className="space-y-2">
      <Textarea aria-label="Feedback của reviewer" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Feedback (bắt buộc khi yêu cầu sửa hoặc từ chối)" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => decide("approved")} className="bg-success hover:bg-success/90"><BadgeCheck /> Phê duyệt</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => decide("changes_requested")}><RotateCcw /> Yêu cầu sửa</Button>
        <Button size="sm" variant="outline" disabled={pending} className="text-danger" onClick={() => decide("rejected")}><XCircle /> Từ chối</Button>
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
      </div>
    </div>
  );
}

const DECISION = {
  pending: { label: "Chờ duyệt", tone: "warning" },
  approved: { label: "Đã duyệt", tone: "success" },
  changes_requested: { label: "Yêu cầu sửa", tone: "danger" },
  rejected: { label: "Từ chối", tone: "danger" },
  cancelled: { label: "Đã huỷ", tone: "muted" },
} as const;

export function ApprovalPanel({ detail, lookups, canDecide, currentUserId }: { detail: Detail; lookups: LookupsClient; canDecide: boolean; currentUserId: string }) {
  const pending = detail.approvals.find((a) => a.status === "pending");
  const latest = detail.approvals[0];
  const name = (id: string | null) => lookups.users.find((u) => u.id === id)?.name ?? "—";
  const shown = pending ?? latest;
  if (!shown) return null;
  const d = DECISION[shown.status as keyof typeof DECISION] ?? DECISION.pending;
  return (
    <div className="mb-4 rounded-lg border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {shown.status === "pending" ? <Clock className="size-4 text-warning" /> : <BadgeCheck className="size-4 text-muted-foreground" />}
        <span className="font-medium">Phê duyệt {shown.stage === "client" ? "Client" : "Internal"} — v{shown.revision}</span>
        <Badge tone={d.tone}>{d.label}</Badge>
        <span className="text-xs text-muted-foreground">
          Gửi bởi {name(shown.requestedById)} · {formatDateTime(shown.createdAt)}
          {shown.reviewerId ? ` · Reviewer: ${name(shown.reviewerId)}` : ""}
        </span>
      </div>
      {shown.message ? <p className="mt-2 whitespace-pre-line text-xs text-muted-foreground">“{shown.message}”</p> : null}
      {shown.decisionNote ? <p className="mt-2 whitespace-pre-line rounded bg-surface-2 px-2 py-1.5 text-xs"><b>Feedback:</b> {shown.decisionNote}</p> : null}
      {pending && canDecide && pending.requestedById !== currentUserId ? (
        <div className="mt-3 border-t pt-3"><DecisionForm requestId={pending.id} /></div>
      ) : pending && canDecide ? (
        <div className="mt-3 border-t pt-3">
          <p className="mb-2 text-xs text-muted-foreground">Bạn là người gửi yêu cầu này. Nên để người khác duyệt (four-eyes).</p>
          <DecisionForm requestId={pending.id} />
        </div>
      ) : null}
    </div>
  );
}
