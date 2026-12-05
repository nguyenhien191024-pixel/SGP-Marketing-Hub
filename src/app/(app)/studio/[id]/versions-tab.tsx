"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RotateCcw } from "lucide-react";
import type { LookupsClient } from "@/lib/lookups-client";
import { restoreRevision } from "@/server/content";
import { formatDateTime } from "@/lib/dates";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { DiffView, snapshotText } from "@/components/shared/diff-view";
import type { Detail } from "./studio-editor";

export function VersionsTab({
  contentId,
  revisions,
  current,
  lookups,
  editable,
}: {
  contentId: string;
  revisions: Detail["revisions"];
  current: Record<string, unknown>;
  lookups: LookupsClient;
  editable: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [left, setLeft] = useState<string>(revisions[0] ? String(revisions[0].revision) : "");
  const [right, setRight] = useState<string>("current");
  const name = (id: string | null) => lookups.users.find((u) => u.id === id)?.name ?? "—";

  const textOf = (key: string) =>
    key === "current" ? snapshotText(current) : snapshotText((revisions.find((r) => String(r.revision) === key)?.snapshot ?? {}) as Record<string, unknown>);
  const a = useMemo(() => textOf(left), [left, revisions, current]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = useMemo(() => textOf(right), [right, revisions, current]); // eslint-disable-line react-hooks/exhaustive-deps

  if (revisions.length === 0) {
    return (
      <Card>
        <EmptyState title="Chưa có phiên bản đã lưu" description="Bấm “Lưu phiên bản” để chụp lại nội dung hiện tại. Mỗi lần gửi duyệt cũng tự tạo một phiên bản." />
      </Card>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <Card>
        <CardHeader title="Lịch sử phiên bản" />
        <ul className="divide-y">
          {revisions.map((r) => (
            <li key={r.id} className="px-4 py-2.5 text-xs">
              <div className="flex items-center justify-between">
                <b>v{r.revision}</b>
                {editable ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (!confirm(`Khôi phục nội dung về v${r.revision}? Nội dung hiện tại vẫn có thể xem lại nếu bạn đã lưu phiên bản.`)) return;
                      startTransition(async () => {
                        const res = await restoreRevision(contentId, r.revision);
                        if (res.ok) {
                          toast.success(res.message);
                          window.location.reload();
                        } else toast.error(res.error);
                        router.refresh();
                      });
                    }}
                  >
                    <RotateCcw /> Khôi phục
                  </Button>
                ) : null}
              </div>
              <p className="text-muted-foreground">{formatDateTime(r.createdAt)} · {name(r.createdById)}</p>
              {r.note ? <p className="mt-0.5">{r.note}</p> : null}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <CardHeader
          title="So sánh phiên bản"
          action={
            <div className="flex items-center gap-2 text-xs">
              <Select aria-label="Phiên bản gốc" className="h-8 w-auto text-xs" value={left} onChange={(e) => setLeft(e.target.value)}>
                {revisions.map((r) => <option key={r.id} value={r.revision}>v{r.revision}</option>)}
              </Select>
              →
              <Select aria-label="Phiên bản so sánh" className="h-8 w-auto text-xs" value={right} onChange={(e) => setRight(e.target.value)}>
                <option value="current">Bản hiện tại</option>
                {revisions.map((r) => <option key={r.id} value={r.revision}>v{r.revision}</option>)}
              </Select>
            </div>
          }
        />
        <CardBody><DiffView before={a} after={b} /></CardBody>
      </Card>
    </div>
  );
}
