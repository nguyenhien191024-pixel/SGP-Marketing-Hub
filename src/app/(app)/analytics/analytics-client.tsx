"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Pencil, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { CHANNEL_METRICS, KPI_METRICS, METRIC_LABELS } from "@/lib/metrics";
import { deleteChannelMetric, deleteContentMetric, deleteKpiTarget, importContentMetrics, saveChannelMetric, saveKpiTarget, type MetricImportReport } from "@/server/analytics";
import { syncMetaNow } from "@/server/meta";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Notice } from "@/components/ui/feedback";
import { EntityFormDialog, type FieldDef } from "@/components/shared/entity-form";
import { ConfirmAction } from "@/components/shared/confirm-button";

type Platform = { key: string; name: string };

const metricOptions = (keys: readonly string[]) => keys.map((k) => ({ value: k, label: METRIC_LABELS[k] ?? k }));

function channelFields(platforms: Platform[]): FieldDef[] {
  return [
    { name: "platform", label: "Nền tảng", type: "select", required: true, options: platforms.map((p) => ({ value: p.key, label: p.name })) },
    { name: "metric", label: "Chỉ số", type: "select", required: true, options: metricOptions(CHANNEL_METRICS) },
    { name: "periodStart", label: "Từ ngày", type: "date", required: true },
    { name: "periodEnd", label: "Đến ngày", type: "date", required: true, hint: "Số liệu cộng dồn trong tháng: nhập kỳ từ đầu tháng tới ngày lấy số." },
    { name: "value", label: "Giá trị", type: "number", required: true },
    { name: "source", label: "Nguồn số liệu", required: true, placeholder: "Meta Business Suite → Insights → Tổng quan", hint: "Bắt buộc. Ghi rõ công cụ và màn hình lấy số." },
    { name: "note", label: "Ghi chú", type: "textarea", rows: 2, wide: true },
  ];
}

export function ChannelMetricButton({
  platforms,
  record,
  defaults,
}: {
  platforms: Platform[];
  record?: { id: string; platform: string; metric: string; periodStart: string; periodEnd: string; value: number; source: string; note: string | null };
  defaults?: { periodStart: string; periodEnd: string; platform?: string };
}) {
  return (
    <EntityFormDialog
      title={record ? "Sửa số liệu kênh" : "Nhập số liệu kênh"}
      description="Chỉ nhập số liệu thật lấy từ công cụ của nền tảng. Hệ thống không ước tính hay tự sinh số."
      size="md"
      fields={channelFields(platforms)}
      initial={record ?? { platform: defaults?.platform ?? platforms[0]?.key, metric: "views", periodStart: defaults?.periodStart, periodEnd: defaults?.periodEnd }}
      submit={(v) => saveChannelMetric(record?.id ?? null, v)}
      trigger={
        record ? (
          <Button size="icon" variant="ghost" aria-label="Sửa số liệu"><Pencil /></Button>
        ) : (
          <Button size="sm"><Plus /> Nhập số liệu kênh</Button>
        )
      }
    />
  );
}

export function DeleteChannelMetricButton({ id, label }: { id: string; label: string }) {
  return (
    <ConfirmAction
      danger
      title="Xoá số liệu này?"
      description={label}
      confirmLabel="Xoá"
      action={() => deleteChannelMetric(id)}
      trigger={<Button size="icon" variant="ghost" aria-label="Xoá số liệu"><Trash2 /></Button>}
    />
  );
}

function kpiFields(platforms: Platform[], months: { value: string; label: string }[]): FieldDef[] {
  return [
    { name: "period", label: "Kỳ", type: "select", required: true, options: months },
    { name: "platform", label: "Nền tảng", type: "select", required: true, options: platforms.map((p) => ({ value: p.key, label: p.name })) },
    { name: "metric", label: "Chỉ số", type: "select", required: true, options: metricOptions(KPI_METRICS) },
    { name: "target", label: "Mục tiêu", type: "number", required: true },
    {
      name: "status",
      label: "Trạng thái",
      type: "select",
      required: true,
      options: [
        { value: "proposed", label: "Đề xuất" },
        { value: "approved", label: "Đã duyệt" },
      ],
    },
    { name: "note", label: "Cơ sở đặt mục tiêu", type: "textarea", rows: 2, wide: true, hint: "VD: baseline T11 × hệ số tăng trưởng. Ghi rõ để người duyệt kiểm tra." },
  ];
}

export function KpiButton({
  platforms,
  months,
  record,
  period,
}: {
  platforms: Platform[];
  months: { value: string; label: string }[];
  record?: { id: string; platform: string; period: string; metric: string; target: number; status: string; note: string | null };
  period: string;
}) {
  return (
    <EntityFormDialog
      title={record ? "Sửa KPI" : "Thêm KPI"}
      size="md"
      fields={kpiFields(platforms, months)}
      initial={record ?? { period, platform: platforms[0]?.key, metric: "posts", status: "proposed" }}
      submit={(v) => saveKpiTarget(record?.id ?? null, v)}
      trigger={
        record ? (
          <Button size="icon" variant="ghost" aria-label="Sửa KPI"><Pencil /></Button>
        ) : (
          <Button size="sm" variant="outline"><Plus /> Thêm KPI</Button>
        )
      }
    />
  );
}

export function DeleteKpiButton({ id, label }: { id: string; label: string }) {
  return (
    <ConfirmAction
      danger
      title="Xoá KPI này?"
      description={label}
      confirmLabel="Xoá"
      action={() => deleteKpiTarget(id)}
      trigger={<Button size="icon" variant="ghost" aria-label="Xoá KPI"><Trash2 /></Button>}
    />
  );
}

export function DeleteContentMetricButton({ id, label }: { id: string; label: string }) {
  return (
    <ConfirmAction
      danger
      title="Xoá lần đo này?"
      description={label}
      confirmLabel="Xoá"
      action={() => deleteContentMetric(id)}
      trigger={<Button size="icon" variant="ghost" aria-label="Xoá lần đo"><Trash2 /></Button>}
    />
  );
}

const TEMPLATE_HEADER = ["Content ID", "Platform", "Captured At", "Source", "Views", "Reach", "Impressions", "Engagement", "Reactions", "Comments", "Shares", "Saves", "Link Clicks", "Leads"];

function downloadTemplate() {
  const example = ["SGP-0001", "facebook", "2026-12-15", "Meta Business Suite — Insights bài viết", "", "", "", "", "", "", "", "", "", ""];
  const csv = "﻿" + [TEMPLATE_HEADER, example].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "mau-so-lieu-noi-dung.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportMetricsForm({ platforms, defaultDate }: { platforms: Platform[]; defaultDate: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [report, setReport] = useState<MetricImportReport | null>(null);
  return (
    <div className="space-y-3">
      <form
        className="grid gap-3 md:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          start(async () => {
            const res = await importContentMetrics(fd);
            if (res.ok) {
              setReport(res.data);
              if (res.data.imported) toast.success(res.message);
              else toast.warning(res.message ?? "Không có dòng hợp lệ");
              form.reset();
              router.refresh();
            } else {
              setReport(null);
              toast.error(res.error);
            }
          });
        }}
      >
        <Field label="File CSV / Excel" htmlFor="mi-file" className="md:col-span-2">
          <Input id="mi-file" name="file" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
        </Field>
        <Field label="Nền tảng mặc định" htmlFor="mi-platform">
          <Select id="mi-platform" name="platform" defaultValue="">
            <option value="">Theo cột Platform / nội dung</option>
            {platforms.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Ngày đo mặc định" htmlFor="mi-date">
          <Input id="mi-date" name="capturedAt" type="date" defaultValue={defaultDate} />
        </Field>
        <Field label="Nguồn mặc định (khi file không có cột Source)" htmlFor="mi-source" className="md:col-span-3">
          <Input id="mi-source" name="source" placeholder="VD: TikTok Studio → Analytics → Bài đăng" maxLength={200} />
        </Field>
        <div className="flex items-end gap-2">
          <Button type="submit" disabled={pending}><Upload /> {pending ? "Đang nhập…" : "Nhập số liệu"}</Button>
          <Button type="button" variant="ghost" onClick={downloadTemplate}><Download /> File mẫu</Button>
        </div>
      </form>
      {report ? (
        <Notice tone={report.skipped.length ? "warning" : "success"}>
          <p>
            Dòng tiêu đề: {report.headerRow} · Cột nhận diện: {report.mapped.join(", ")} · Đã nhập <b>{report.imported}</b> dòng
            {report.skipped.length ? <>, bỏ qua <b>{report.skipped.length}</b>:</> : "."}
          </p>
          {report.skipped.length ? (
            <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">
              {report.skipped.slice(0, 50).map((s) => (
                <li key={s.row}>Dòng {s.row}: {s.reason}</li>
              ))}
            </ul>
          ) : null}
        </Notice>
      ) : null}
    </div>
  );
}

export function SyncMetaButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await syncMetaNow();
          if (res.ok) {
            toast.success(res.message);
            router.refresh();
          } else toast.error(res.error);
        })
      }
    >
      <RefreshCw className={pending ? "animate-spin" : undefined} /> {pending ? "Đang đồng bộ…" : "Đồng bộ ngay"}
    </Button>
  );
}
