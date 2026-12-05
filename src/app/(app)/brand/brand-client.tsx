"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { History, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { BrandEntry, PriceEntry } from "@/lib/db/schema";
import { BRAND_SECTIONS, VERIFICATION } from "@/lib/constants";
import { formatDateTime } from "@/lib/dates";
import { deleteBrandEntry, deletePriceEntry, getBrandHistory, restoreBrandVersion, saveBrandEntry, savePriceEntry } from "@/server/brand";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/feedback";
import { EntityFormDialog, type FieldDef } from "@/components/shared/entity-form";
import { DiffView } from "@/components/shared/diff-view";

const verifyOptions = (canVerify: boolean) =>
  Object.entries(VERIFICATION)
    .filter(([k]) => canVerify || k !== "verified")
    .map(([value, v]) => ({ value, label: v.label }));

const entryFields = (canVerify: boolean): FieldDef[] => [
  { name: "section", label: "Mục", type: "select", required: true, options: BRAND_SECTIONS.map((s) => ({ value: s.key, label: s.label })) },
  { name: "verification", label: "Xác minh", type: "select", required: true, options: verifyOptions(canVerify), hint: canVerify ? undefined : "Cần quyền xác minh để đánh dấu Đã xác nhận" },
  { name: "title", label: "Tiêu đề", required: true, wide: true },
  { name: "body", label: "Nội dung", type: "textarea", rows: 10 },
  { name: "source", label: "Nguồn xác nhận", wide: true, placeholder: "VD: Bảng giá nội bộ T12/2026, xác nhận bởi Sales" },
  { name: "effectiveFrom", label: "Hiệu lực từ", type: "date" },
  { name: "effectiveTo", label: "Hiệu lực đến", type: "date" },
  { name: "tags", label: "Tags", type: "tags", wide: true },
];

export function NewBrandEntryButton({ section, canVerify }: { section: string; canVerify: boolean }) {
  return (
    <EntityFormDialog
      title="Thêm mục Brand Knowledge"
      fields={entryFields(canVerify)}
      initial={{ section: BRAND_SECTIONS.some((s) => s.key === section) ? section : "overview", verification: "pending" }}
      submit={(v) => saveBrandEntry(null, v)}
      trigger={<Button size="sm"><Plus /> Thêm mục</Button>}
    />
  );
}

export function BrandEntryActions({ entry, canVerify }: { entry: BrandEntry; canVerify: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center">
      <EntityFormDialog
        title={`Sửa “${entry.title}”`}
        description="Mỗi lần lưu tạo một phiên bản mới. Sửa nội dung đã xác nhận mà không có quyền xác minh sẽ chuyển về Chờ xác nhận."
        fields={entryFields(canVerify || entry.verification === "verified")}
        initial={entry as unknown as Record<string, unknown>}
        submit={(v) => saveBrandEntry(entry.id, v)}
        trigger={<Button size="icon" variant="ghost" aria-label="Sửa"><Pencil /></Button>}
      />
      <HistoryDialog entry={entry} />
      {canVerify ? (
        <Button
          size="icon"
          variant="ghost"
          aria-label="Xoá"
          disabled={pending}
          onClick={() => {
            if (!confirm(`Xoá “${entry.title}” và toàn bộ lịch sử phiên bản?`)) return;
            start(async () => {
              const res = await deleteBrandEntry(entry.id);
              if (res.ok) {
                toast.success(res.message ?? "Đã xoá");
                router.refresh();
              } else toast.error(res.error);
            });
          }}
        >
          <Trash2 />
        </Button>
      ) : null}
    </div>
  );
}

type Version = Awaited<ReturnType<typeof getBrandHistory>>[number];

function HistoryDialog({ entry }: { entry: BrandEntry }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Version[] | null>(null);
  const [pending, start] = useTransition();
  const [compare, setCompare] = useState<number | null>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setRows(null);
          getBrandHistory(entry.id).then(setRows).catch(() => toast.error("Không tải được lịch sử"));
        }
      }}
    >
      <Button size="icon" variant="ghost" aria-label="Lịch sử phiên bản" onClick={() => setOpen(true)}><History /></Button>
      <DialogContent title={`Lịch sử: ${entry.title}`} description="So sánh với bản hiện tại hoặc khôi phục một phiên bản cũ." size="lg">
        {!rows ? (
          <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        ) : (
          <div className="space-y-2">
            {rows.map((r) => {
              const v = VERIFICATION[r.verification as keyof typeof VERIFICATION] ?? VERIFICATION.pending;
              const current = r.version === entry.version;
              return (
                <div key={r.id} className="rounded-md border">
                  <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                    <span className="font-semibold">v{r.version}</span>
                    <Badge tone={v.tone}>{v.label}</Badge>
                    <span className="text-muted-foreground">{r.changedBy} · {formatDateTime(r.createdAt)}</span>
                    {current ? <Badge tone="brand">Hiện tại</Badge> : (
                      <span className="ml-auto flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setCompare(compare === r.version ? null : r.version)}>{compare === r.version ? "Ẩn so sánh" : "So sánh"}</Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const res = await restoreBrandVersion(entry.id, r.version);
                              if (res.ok) {
                                toast.success(res.message ?? "Đã khôi phục");
                                setOpen(false);
                                router.refresh();
                              } else toast.error(res.error);
                            })
                          }
                        >
                          <RotateCcw /> Khôi phục
                        </Button>
                      </span>
                    )}
                  </div>
                  {compare === r.version ? (
                    <div className="border-t p-2"><DiffView before={`${r.title}\n\n${r.body}`} after={`${entry.title}\n\n${entry.body}`} /></div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

const priceFields = (services: { value: string; label: string }[], markets: { value: string; label: string }[], canVerify: boolean): FieldDef[] => [
  { name: "route", label: "Tuyến", required: true, placeholder: "VD: HCM → Mỹ (đường bay)" },
  { name: "marketKey", label: "Thị trường", type: "select", options: markets },
  { name: "serviceId", label: "Dịch vụ", type: "select", options: services },
  { name: "weightBand", label: "Nấc cân", placeholder: "VD: 10–20kg" },
  { name: "price", label: "Giá", required: true, placeholder: "Nhập đúng theo bảng giá đã duyệt" },
  { name: "unit", label: "Đơn vị", required: true },
  { name: "transitTime", label: "Thời gian vận chuyển", placeholder: "VD: 7–10 ngày làm việc" },
  { name: "verification", label: "Xác minh", type: "select", required: true, options: verifyOptions(canVerify) },
  { name: "includes", label: "Bao gồm", type: "textarea", rows: 2 },
  { name: "conditions", label: "Điều kiện / lưu ý", type: "textarea", rows: 2 },
  { name: "source", label: "Nguồn", wide: true },
  { name: "effectiveFrom", label: "Hiệu lực từ", type: "date" },
  { name: "effectiveTo", label: "Hiệu lực đến", type: "date" },
];

export function NewPriceButton({ services, markets, canVerify }: { services: { value: string; label: string }[]; markets: { value: string; label: string }[]; canVerify: boolean }) {
  return (
    <EntityFormDialog
      title="Thêm giá cước"
      fields={priceFields(services, markets, canVerify)}
      initial={{ unit: "VND/kg", verification: "pending" }}
      submit={(v) => savePriceEntry(null, v)}
      trigger={<Button size="sm"><Plus /> Thêm giá</Button>}
    />
  );
}

export function PriceActions({ price, services, markets, canVerify }: { price: PriceEntry; services: { value: string; label: string }[]; markets: { value: string; label: string }[]; canVerify: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex">
      <EntityFormDialog
        title="Sửa giá cước"
        fields={priceFields(services, markets, canVerify)}
        initial={price as unknown as Record<string, unknown>}
        submit={(v) => savePriceEntry(price.id, v)}
        trigger={<Button size="icon" variant="ghost" aria-label="Sửa giá"><Pencil /></Button>}
      />
      {canVerify ? (
        <Button
          size="icon"
          variant="ghost"
          aria-label="Xoá giá"
          disabled={pending}
          onClick={() => {
            if (!confirm("Xoá dòng giá này?")) return;
            start(async () => {
              const res = await deletePriceEntry(price.id);
              if (res.ok) {
                toast.success(res.message ?? "Đã xoá");
                router.refresh();
              } else toast.error(res.error);
            });
          }}
        >
          <Trash2 />
        </Button>
      ) : null}
    </div>
  );
}
