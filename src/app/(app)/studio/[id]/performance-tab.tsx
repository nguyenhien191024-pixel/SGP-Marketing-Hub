"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import type { LookupsClient } from "@/lib/lookups-client";
import { addContentMetric } from "@/server/content";
import { formatDate, todayVN } from "@/lib/dates";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import type { Detail } from "./studio-editor";
import { SourceStamp } from "@/components/shared/source-stamp";

const FIELDS = [
  ["views", "Views"], ["reach", "Reach"], ["impressions", "Impressions"], ["engagement", "Engagement"],
  ["reactions", "Reactions"], ["comments", "Comments"], ["shares", "Shares"], ["saves", "Saves"],
  ["linkClicks", "Link clicks"], ["leads", "Leads (inbox/form)"],
] as const;

export function PerformanceTab({
  contentId, metrics, lookups, platforms, canEdit, performanceNote, setNote,
}: {
  contentId: string; metrics: Detail["metrics"]; lookups: LookupsClient; platforms: string[]; canEdit: boolean;
  performanceNote: string | null; setNote: (v: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4">
      <Notice tone="info">Chỉ nhập số liệu thật, kèm nguồn (VD: Meta Business Suite, TikTok Studio). Hệ thống không tự sinh hay ước tính số liệu. Từ 31/10/2026 Meta dùng Views/Viewers thay cho Reach.</Notice>
      <Card>
        <CardHeader
          title="Số liệu theo lần đo"
          action={canEdit ? <Button size="sm" variant="outline" onClick={() => setOpen((o) => !o)}><Plus /> Nhập số liệu</Button> : null}
        />
        {open ? (
          <CardBody className="border-b">
            <form
              className="grid gap-3 md:grid-cols-5"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const data: Record<string, unknown> = { contentId, platform: fd.get("platform"), capturedAt: fd.get("capturedAt"), source: fd.get("source") };
                for (const [k] of FIELDS) {
                  const v = String(fd.get(k) ?? "").trim();
                  data[k] = v === "" ? null : v;
                }
                startTransition(async () => {
                  const r = await addContentMetric(data);
                  if (r.ok) {
                    toast.success(r.message);
                    setOpen(false);
                    router.refresh();
                  } else toast.error(r.error);
                });
              }}
            >
              <Field label="Nền tảng" htmlFor="m-platform">
                <Select id="m-platform" name="platform" defaultValue={platforms[0] ?? "facebook"}>
                  {lookups.platforms.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
                </Select>
              </Field>
              <Field label="Ngày đo" htmlFor="m-date"><Input id="m-date" name="capturedAt" type="date" defaultValue={todayVN()} required /></Field>
              <Field label="Nguồn số liệu *" htmlFor="m-source" className="md:col-span-3"><Input id="m-source" name="source" required minLength={2} placeholder="Meta Business Suite — Insights bài viết" /></Field>
              {FIELDS.map(([k, label]) => (
                <Field key={k} label={label} htmlFor={`m-${k}`}><Input id={`m-${k}`} name={k} type="number" min={0} inputMode="numeric" /></Field>
              ))}
              <div className="flex items-end md:col-span-5"><Button type="submit" disabled={pending}>Lưu số liệu</Button></div>
            </form>
          </CardBody>
        ) : null}
        {metrics.length > 0 ? (
          <SourceStamp
            className="border-b px-4 py-2"
            sources={metrics.map((m) => m.source)}
            at={metrics.map((m) => String(m.createdAt)).sort().at(-1) ?? null}
          />
        ) : null}
        {metrics.length === 0 ? (
          <EmptyState title="Chưa có số liệu" description="Nhập sau khi bài đã đăng 24h / 7 ngày để so sánh." />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-2/60 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Ngày đo</th>
                  <th className="px-3 py-2 text-left font-medium">Nền tảng</th>
                  {FIELDS.map(([k, l]) => <th key={k} className="px-3 py-2 text-right font-medium">{l}</th>)}
                  <th className="px-3 py-2 text-left font-medium">Nguồn</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {metrics.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2">{formatDate(m.capturedAt)}</td>
                    <td className="px-3 py-2">{lookups.platforms.find((p) => p.key === m.platform)?.name ?? m.platform}</td>
                    {FIELDS.map(([k]) => <td key={k} className="px-3 py-2 text-right tabular-nums">{m[k] === null ? "—" : Number(m[k]).toLocaleString("vi-VN")}</td>)}
                    <td className="px-3 py-2 text-muted-foreground">{m.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card>
        <CardHeader title="Nhận định hiệu quả" description="Giả thuyết về nguyên nhân — không kết luận nhân quả từ tương quan" />
        <CardBody><Textarea rows={4} value={performanceNote ?? ""} readOnly={!canEdit} onChange={(e) => setNote(e.target.value)} aria-label="Nhận định hiệu quả" /></CardBody>
      </Card>
    </div>
  );
}
