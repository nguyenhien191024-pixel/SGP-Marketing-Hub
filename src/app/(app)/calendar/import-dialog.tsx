"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { importContent, type ImportReport } from "@/server/import";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";

export function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setReport(null);
          setError(null);
        }
      }}
    >
      <DialogContent title="Import nội dung từ CSV / Excel" description="Hỗ trợ file Export của hệ thống và file CONTENT CALENDAR từ Google Sheets (tải về dạng .xlsx/.csv)." size="md">
        {report ? (
          <div className="space-y-3 text-sm">
            <Notice tone="success">Đã tạo {report.created} nội dung. Dòng tiêu đề nhận diện: dòng {report.headerRow}.</Notice>
            <p className="text-xs text-muted-foreground">Cột đã map: {report.mapped.join(", ")}</p>
            {report.skipped.length > 0 ? (
              <div>
                <p className="mb-1 text-xs font-medium">Bỏ qua {report.skipped.length} dòng:</p>
                <ul className="scroll-thin max-h-48 overflow-y-auto rounded border text-xs">
                  {report.skipped.map((s) => (
                    <li key={s.row} className="border-b px-2 py-1 last:border-0">Dòng {s.row}: {s.reason}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Xong</Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              setError(null);
              startTransition(async () => {
                const res = await importContent(fd);
                if (res.ok) {
                  setReport(res.data);
                  toast.success(res.message);
                  router.refresh();
                } else setError(res.error);
              });
            }}
            className="space-y-4"
          >
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-input px-4 py-8 text-center hover:bg-surface-2">
              <FileSpreadsheet className="size-6 text-muted-foreground" />
              <span className="text-sm">Chọn file .xlsx hoặc .csv (tối đa 5 MB, 2.000 dòng)</span>
              <input type="file" name="file" accept=".csv,.xlsx" required className="text-xs" />
            </label>
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              <li>Bắt buộc có cột <b>Title</b>. Ngày dạng DD/MM/YYYY hoặc YYYY-MM-DD.</li>
              <li>Pillar nhận diện theo mã (P1, P2…). Trạng thái “On Air” được hiểu là Published.</li>
              <li>Import luôn tạo nội dung mới — không ghi đè dữ liệu hiện có, không sửa file gốc.</li>
            </ul>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Huỷ</Button>
              <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} Import</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
