"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/feedback";
import { DiffView, snapshotText } from "@/components/shared/diff-view";
import { DecisionForm } from "../studio/[id]/approval-panel";
import { cn } from "@/lib/utils";

export function ReviewItem({
  request,
  content,
  snapshot,
  previous,
  canDecide,
  defaultOpen,
}: {
  request: { id: string; revision: number; stage: string; message: string | null; createdAt: string; requestedBy: string; reviewer: string | null; isMine: boolean };
  content: { id: string; code: string; title: string; publish: string; verificationNote: string | null; stale: boolean };
  snapshot: Record<string, unknown>;
  previous: { revision: number; snapshot: Record<string, unknown> } | null;
  canDecide: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const [mode, setMode] = useState<"content" | "diff">("content");
  return (
    <Card className={cn(open && "ring-1 ring-primary/20")}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", !open && "-rotate-90")} />
        <span className="font-mono text-[11px] text-muted-foreground">{content.code}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{content.title}</span>
        <Badge tone="brand">{request.stage === "client" ? "Client" : "Internal"} · v{request.revision}</Badge>
        <span className="hidden text-xs text-muted-foreground md:inline">Đăng {content.publish}</span>
        <span className="hidden text-xs text-muted-foreground lg:inline">{request.requestedBy} · {request.createdAt}</span>
      </button>
      {open ? (
        <div className="border-t px-4 py-3">
          {request.message ? <p className="mb-2 whitespace-pre-line text-xs text-muted-foreground">Lời nhắn: “{request.message}”</p> : null}
          {content.verificationNote ? <Notice tone="warning" className="mb-2"><b>Cần xác minh:</b> {content.verificationNote}</Notice> : null}
          {content.stale ? <Notice tone="danger" className="mb-2">Nội dung đã được sửa sau khi gửi duyệt — yêu cầu này không còn hiệu lực.</Notice> : null}
          <div className="mb-2 flex items-center gap-2 text-xs">
            <button type="button" className={cn("rounded px-2 py-1", mode === "content" ? "bg-surface-2 font-medium" : "text-muted-foreground")} onClick={() => setMode("content")}>Nội dung v{request.revision}</button>
            <button type="button" disabled={!previous} className={cn("rounded px-2 py-1 disabled:opacity-40", mode === "diff" ? "bg-surface-2 font-medium" : "text-muted-foreground")} onClick={() => setMode("diff")}>
              So sánh với {previous ? `v${previous.revision}` : "bản trước (chưa có)"}
            </button>
            <Link href={`/studio/${content.id}`} className="ml-auto inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-3" /> Mở Studio</Link>
          </div>
          {mode === "content" ? (
            <pre className="scroll-thin max-h-[50vh] overflow-auto whitespace-pre-wrap rounded border bg-surface-2/40 p-3 font-sans text-sm leading-relaxed">{snapshotText(snapshot) || "Không có nội dung."}</pre>
          ) : previous ? (
            <DiffView before={snapshotText(previous.snapshot)} after={snapshotText(snapshot)} />
          ) : null}
          {canDecide && !content.stale ? (
            <div className="mt-3 border-t pt-3">
              {request.isMine ? <p className="mb-2 text-xs text-muted-foreground">Bạn là người gửi yêu cầu này — nên để người khác duyệt.</p> : null}
              <DecisionForm requestId={request.id} />
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
