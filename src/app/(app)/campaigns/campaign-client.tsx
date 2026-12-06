"use client";

import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { Campaign } from "@/lib/db/schema";
import { CAMPAIGN_STATUSES } from "@/lib/metrics";
import { deleteCampaign, saveCampaign } from "@/server/campaigns";
import { Button } from "@/components/ui/button";
import { EntityFormDialog, type FieldDef } from "@/components/shared/entity-form";
import { ConfirmAction } from "@/components/shared/confirm-button";

type Market = { key: string; name: string };

function campaignFields(markets: Market[]): FieldDef[] {
  return [
    { name: "name", label: "Tên campaign", required: true, wide: true, placeholder: "VD: Gửi quà Tết đi Mỹ/Úc 2027" },
    { name: "status", label: "Trạng thái", type: "select", required: true, options: Object.entries(CAMPAIGN_STATUSES).map(([value, label]) => ({ value, label })) },
    { name: "color", label: "Màu nhận diện", type: "color" },
    { name: "startDate", label: "Bắt đầu", type: "date" },
    { name: "endDate", label: "Kết thúc", type: "date" },
    { name: "objective", label: "Mục tiêu (Objective)", type: "textarea", rows: 2, wide: true, placeholder: "Mục tiêu đo được: số lead, số yêu cầu báo giá… trong khoảng thời gian" },
    { name: "targetAudience", label: "Target audience", type: "textarea", rows: 2, wide: true },
    { name: "bigIdea", label: "Big idea", type: "textarea", rows: 3, wide: true },
    { name: "keyMessage", label: "Key message", type: "textarea", rows: 2, wide: true },
    { name: "markets", label: "Thị trường", type: "chips", wide: true, options: markets.map((m) => ({ value: m.key, label: m.name })) },
    { name: "kpi", label: "KPI campaign", type: "textarea", rows: 2, wide: true, hint: "Ghi chỉ số + mục tiêu + nguồn đo. Số chưa có cơ sở thì ghi [cần xác minh]." },
    { name: "budgetNote", label: "Ghi chú ngân sách", type: "textarea", rows: 2, wide: true, hint: "Chỉ là ghi chú. Hệ thống không chạy hay thay đổi ngân sách quảng cáo." },
  ];
}

export function NewCampaignButton({ markets }: { markets: Market[] }) {
  const router = useRouter();
  return (
    <EntityFormDialog
      title="Tạo campaign"
      fields={campaignFields(markets)}
      initial={{ status: "planned", color: "#f97316", markets: [] }}
      submit={(v) => saveCampaign(null, v)}
      onSaved={(d) => {
        const id = (d as { id?: string } | undefined)?.id;
        if (id) router.push(`/campaigns/${id}`);
      }}
      trigger={<Button size="sm"><Plus /> Tạo campaign</Button>}
    />
  );
}

export function EditCampaignButton({ campaign, markets }: { campaign: Campaign; markets: Market[] }) {
  return (
    <EntityFormDialog
      title={`Sửa campaign “${campaign.name}”`}
      fields={campaignFields(markets)}
      initial={campaign as unknown as Record<string, unknown>}
      submit={(v) => saveCampaign(campaign.id, v)}
      trigger={<Button size="sm" variant="outline"><Pencil /> Sửa brief</Button>}
    />
  );
}

export function DeleteCampaignButton({ id, name, count }: { id: string; name: string; count: number }) {
  const router = useRouter();
  return (
    <ConfirmAction
      danger
      title={`Xoá campaign “${name}”?`}
      description={count ? `${count} nội dung đang gắn campaign này sẽ được giữ nguyên, chỉ bỏ liên kết.` : "Campaign chưa có nội dung nào."}
      confirmLabel="Xoá campaign"
      action={async () => {
        const r = await deleteCampaign(id);
        if (r.ok) router.push("/campaigns");
        return r;
      }}
      trigger={<Button size="sm" variant="ghost" aria-label="Xoá campaign"><Trash2 /></Button>}
    />
  );
}
