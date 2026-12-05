"use client";

import type { LookupsClient } from "@/lib/lookups-client";
import { CONTENT_FORMATS, FUNNEL_STAGES, PRIORITIES } from "@/lib/constants";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { ToggleChips } from "@/components/shared/toggle-chips";
import type { DraftKey } from "./studio-editor";

type DraftLike = Record<DraftKey, unknown> & { markets: string[]; platforms: string[] };

export function PlanningPanel({
  draft,
  set,
  editable,
  lookups,
}: {
  draft: DraftLike;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  set: (key: DraftKey, value: any) => void;
  editable: boolean;
  lookups: LookupsClient;
}) {
  const s = (k: DraftKey) => (draft[k] as string | null) ?? "";
  const angles = lookups.angles.filter((a) => a.pillarId === draft.pillarId);
  const people = lookups.users.filter((u) => u.active);
  return (
    <Card>
      <CardHeader title="Kế hoạch & phân công" description="Tự động lưu" />
      <CardBody className="space-y-3">
        <Field label="Content Pillar" htmlFor="pillarId">
          <Select id="pillarId" value={s("pillarId")} disabled={!editable} onChange={(e) => { set("pillarId", e.target.value || null); set("angleId", null); }}>
            <option value="">— Chưa gắn —</option>
            {lookups.pillars.map((p) => <option key={p.id} value={p.id}>{p.code}. {p.name}</option>)}
          </Select>
        </Field>
        <Field label="Content Angle" htmlFor="angleId">
          <Select id="angleId" value={s("angleId")} disabled={!editable || !draft.pillarId} onChange={(e) => set("angleId", e.target.value || null)}>
            <option value="">—</option>
            {angles.map((a) => <option key={a.id} value={a.id}>{a.code ? `${a.code} ` : ""}{a.name}</option>)}
          </Select>
        </Field>
        <Field label="Campaign" htmlFor="campaignId">
          <Select id="campaignId" value={s("campaignId")} disabled={!editable} onChange={(e) => set("campaignId", e.target.value || null)}>
            <option value="">—</option>
            {lookups.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Format" htmlFor="format">
            <Select id="format" value={s("format")} disabled={!editable} onChange={(e) => set("format", e.target.value || null)}>
              <option value="">—</option>
              {CONTENT_FORMATS.map((f) => <option key={f} value={f}>{f}</option>)}
            </Select>
          </Field>
          <Field label="Funnel" htmlFor="funnelStage">
            <Select id="funnelStage" value={s("funnelStage")} disabled={!editable} onChange={(e) => set("funnelStage", e.target.value || null)}>
              <option value="">—</option>
              {FUNNEL_STAGES.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Topic" htmlFor="topic">
          <Input id="topic" value={s("topic")} readOnly={!editable} onChange={(e) => set("topic", e.target.value)} />
        </Field>
        <Field label="Objective" htmlFor="objective">
          <Input id="objective" value={s("objective")} readOnly={!editable} onChange={(e) => set("objective", e.target.value)} placeholder="VD: Inbox xin báo giá tuyến Mỹ" />
        </Field>
        <Field label="Customer Insight" htmlFor="insight">
          <Textarea id="insight" rows={2} value={s("insight")} readOnly={!editable} onChange={(e) => set("insight", e.target.value)} />
        </Field>
        <Field label="Nền tảng">
          <ToggleChips options={lookups.platforms.filter((p) => p.active || draft.platforms.includes(p.key)).map((p) => ({ value: p.key, label: p.name }))} value={draft.platforms} onChange={(v) => editable && set("platforms", v)} />
        </Field>
        <Field label="Thị trường">
          <ToggleChips options={lookups.markets.map((m) => ({ value: m.key, label: m.name }))} value={draft.markets} onChange={(v) => editable && set("markets", v)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày đăng" htmlFor="publishDate"><Input id="publishDate" type="date" value={s("publishDate")} readOnly={!editable} onChange={(e) => set("publishDate", e.target.value || null)} /></Field>
          <Field label="Giờ đăng" htmlFor="publishTime"><Input id="publishTime" type="time" value={s("publishTime")} readOnly={!editable} onChange={(e) => set("publishTime", e.target.value || null)} /></Field>
          <Field label="Bắt đầu" htmlFor="startDate"><Input id="startDate" type="date" value={s("startDate")} readOnly={!editable} onChange={(e) => set("startDate", e.target.value || null)} /></Field>
          <Field label="Deadline" htmlFor="deadline"><Input id="deadline" type="date" value={s("deadline")} readOnly={!editable} onChange={(e) => set("deadline", e.target.value || null)} /></Field>
        </div>
        {(["assigneeId", "designerId", "editorId"] as const).map((k) => (
          <Field key={k} label={{ assigneeId: "Người phụ trách", designerId: "Designer", editorId: "Video Editor" }[k]} htmlFor={k}>
            <Select id={k} value={s(k)} disabled={!editable} onChange={(e) => set(k, e.target.value || null)}>
              <option value="">— Chưa giao —</option>
              {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </Field>
        ))}
        <Field label="Ưu tiên" htmlFor="priority">
          <Select id="priority" value={s("priority")} disabled={!editable} onChange={(e) => set("priority", e.target.value)}>
            {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </Select>
        </Field>
        <Field label="Published URL" htmlFor="publishedUrl">
          <Input id="publishedUrl" type="url" value={s("publishedUrl")} readOnly={!editable} onChange={(e) => set("publishedUrl", e.target.value)} placeholder="https://facebook.com/…" />
        </Field>
        <Field label="Cần xác minh trước khi đăng" htmlFor="verificationNote" hint="Giá, thời gian, điều kiện hàng chưa được Sales/Operation xác nhận">
          <Textarea id="verificationNote" rows={2} value={s("verificationNote")} readOnly={!editable} onChange={(e) => set("verificationNote", e.target.value)} />
        </Field>
        <Field label="Feedback" htmlFor="feedback">
          <Textarea id="feedback" rows={3} value={s("feedback")} readOnly={!editable} onChange={(e) => set("feedback", e.target.value)} />
        </Field>
        <Field label="Notes" htmlFor="notes">
          <Textarea id="notes" rows={2} value={s("notes")} readOnly={!editable} onChange={(e) => set("notes", e.target.value)} />
        </Field>
      </CardBody>
    </Card>
  );
}
