"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, Target, Trash2 } from "lucide-react";
import type { Angle, Pillar } from "@/lib/db/schema";
import type { Lookups } from "@/lib/data/lookups";
import { FUNNEL_STAGES } from "@/lib/constants";
import { deleteAngle, saveAngle, saveObjective, savePillar } from "@/server/strategy";
import { Button } from "@/components/ui/button";
import { EntityFormDialog, type FieldDef } from "@/components/shared/entity-form";

const STATUS = [
  { value: "active", label: "Đang dùng" },
  { value: "paused", label: "Tạm dừng" },
  { value: "archived", label: "Lưu trữ" },
];

function pillarFields(lookups: Lookups, objectives: { value: string; label: string }[]): FieldDef[] {
  return [
    { name: "code", label: "Mã", required: true, placeholder: "P6" },
    { name: "name", label: "Tên pillar", required: true },
    { name: "objectiveId", label: "Mục tiêu", type: "select", options: objectives },
    { name: "funnelStage", label: "Funnel Stage", type: "select", options: FUNNEL_STAGES.map((f) => ({ value: f.key, label: f.label })) },
    { name: "targetShare", label: "Tỷ trọng kế hoạch (%)", type: "number" },
    { name: "color", label: "Màu", type: "color" },
    { name: "strategicObjective", label: "Strategic Objective", type: "textarea", rows: 2 },
    { name: "targetAudience", label: "Target Audience", type: "textarea", rows: 2 },
    { name: "customerInsight", label: "Customer Insight", type: "textarea", rows: 2 },
    { name: "keyMessage", label: "Key Message", type: "textarea", rows: 2 },
    { name: "touchpoint", label: "Touchpoint" },
    { name: "desiredAction", label: "Desired Action" },
    { name: "kpi", label: "KPI", wide: true },
    { name: "platforms", label: "Nền tảng", type: "chips", options: lookups.platforms.map((p) => ({ value: p.key, label: p.name })) },
    { name: "ownerId", label: "Owner", type: "select", options: lookups.users.filter((u) => u.active).map((u) => ({ value: u.id, label: u.name })) },
    { name: "status", label: "Trạng thái", type: "select", required: true, options: STATUS },
  ];
}

const angleFields: FieldDef[] = [
  { name: "code", label: "Mã", placeholder: "A1" },
  { name: "name", label: "Tên angle", required: true },
  { name: "suggestedTopic", label: "Chủ đề gợi ý", type: "textarea", rows: 2 },
  { name: "touchpoint", label: "Touchpoint" },
  { name: "preferredFormat", label: "Format ưu tiên" },
  { name: "market", label: "Thị trường" },
  { name: "cta", label: "CTA" },
  { name: "kpi", label: "KPI" },
  { name: "status", label: "Trạng thái", type: "select", required: true, options: STATUS },
];

export function NewPillarButton({ lookups, objectives }: { lookups: Lookups; objectives: { value: string; label: string }[] }) {
  return (
    <EntityFormDialog
      title="Thêm Content Pillar"
      fields={pillarFields(lookups, objectives)}
      initial={{ status: "active", color: "#1d4ed8", targetShare: 0, platforms: ["facebook", "tiktok"] }}
      submit={(v) => savePillar(null, v)}
      trigger={<Button size="sm"><Plus /> Thêm pillar</Button>}
    />
  );
}

export function PillarEditButton({ pillar, lookups, objectives }: { pillar: Pillar; lookups: Lookups; objectives: { value: string; label: string }[] }) {
  return (
    <EntityFormDialog
      title={`Sửa pillar ${pillar.code}`}
      fields={pillarFields(lookups, objectives)}
      initial={pillar as unknown as Record<string, unknown>}
      submit={(v) => savePillar(pillar.id, v)}
      trigger={<Button size="sm" variant="outline"><Pencil /> Sửa</Button>}
    />
  );
}

export function NewAngleButton({ pillarId }: { pillarId: string }) {
  return (
    <EntityFormDialog
      title="Thêm Content Angle"
      fields={angleFields}
      initial={{ status: "active" }}
      submit={(v) => saveAngle(null, { ...v, pillarId })}
      trigger={<Button size="sm" variant="ghost"><Plus /> Angle</Button>}
      size="md"
    />
  );
}

export function AngleActions({ angle }: { angle: Angle }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex justify-end">
      <EntityFormDialog
        title="Sửa angle"
        fields={angleFields}
        initial={angle as unknown as Record<string, unknown>}
        submit={(v) => saveAngle(angle.id, { ...v, pillarId: angle.pillarId })}
        trigger={<Button size="icon" variant="ghost" aria-label={`Sửa ${angle.name}`}><Pencil /></Button>}
        size="md"
      />
      <Button
        size="icon"
        variant="ghost"
        aria-label={`Xoá ${angle.name}`}
        disabled={pending}
        onClick={() => {
          if (!confirm(`Xoá angle “${angle.name}”? Nội dung đang dùng angle này sẽ bỏ liên kết.`)) return;
          start(async () => {
            const res = await deleteAngle(angle.id);
            if (res.ok) {
              toast.success(res.message ?? "Đã xoá");
              router.refresh();
            } else toast.error(res.error);
          });
        }}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

export function ObjectiveButton({ objective }: { objective?: { id: string } & Record<string, unknown> }) {
  return (
    <EntityFormDialog
      title={objective ? "Sửa mục tiêu" : "Thêm mục tiêu"}
      fields={[
        { name: "title", label: "Mục tiêu", required: true, wide: true },
        { name: "description", label: "Mô tả", type: "textarea", rows: 2 },
        { name: "kpi", label: "KPI", wide: true },
        { name: "periodStart", label: "Từ ngày", type: "date" },
        { name: "periodEnd", label: "Đến ngày", type: "date" },
        { name: "status", label: "Trạng thái", type: "select", required: true, options: [{ value: "active", label: "Đang theo đuổi" }, { value: "done", label: "Hoàn thành" }, { value: "archived", label: "Lưu trữ" }] },
      ]}
      initial={objective ?? { status: "active" }}
      submit={(v) => saveObjective(objective?.id ?? null, v)}
      trigger={objective ? <Button size="icon" variant="ghost" aria-label="Sửa mục tiêu"><Pencil /></Button> : <Button size="sm" variant="outline"><Target /> Thêm mục tiêu</Button>}
      size="md"
    />
  );
}
