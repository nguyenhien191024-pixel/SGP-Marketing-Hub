"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import { createContent } from "@/server/content";
import type { LookupsClient } from "@/lib/lookups-client";
import { CONTENT_FORMATS, CONTENT_TYPES, FUNNEL_STAGES, PRIORITIES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { ToggleChips } from "./toggle-chips";

export function CreateContentDialog({
  lookups,
  defaultDate,
  trigger,
  open: openProp,
  onOpenChange,
}: {
  lookups: LookupsClient;
  defaultDate?: string;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = onOpenChange ?? setOpenState;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : (
        <DialogTrigger asChild>
          <Button size="sm">
            <Plus /> Tạo nội dung
          </Button>
        </DialogTrigger>
      )}
      <DialogContent title="Tạo nội dung mới" description="Điền thông tin lập kế hoạch. Caption, script và brief viết trong Content Studio." size="lg">
        {open ? <CreateContentForm key={defaultDate ?? "new"} lookups={lookups} defaultDate={defaultDate} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function CreateContentForm({ lookups, defaultDate, onDone }: { lookups: LookupsClient; defaultDate?: string; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pillarId, setPillarId] = useState("");
  const [platforms, setPlatforms] = useState<string[]>(["facebook"]);
  const [markets, setMarkets] = useState<string[]>([]);
  const [recurrence, setRecurrence] = useState("none");

  const angles = lookups.angles.filter((a) => a.pillarId === pillarId);

  const submit = (form: FormData, openStudio: boolean) => {
    const get = (k: string) => String(form.get(k) ?? "");
    startTransition(async () => {
      const res = await createContent({
        title: get("title"),
        pillarId: get("pillarId"),
        angleId: get("angleId"),
        campaignId: get("campaignId"),
        format: get("format"),
        contentType: get("contentType"),
        funnelStage: get("funnelStage"),
        platforms,
        markets,
        publishDate: get("publishDate"),
        publishTime: get("publishTime"),
        deadline: get("deadline"),
        startDate: get("startDate"),
        assigneeId: get("assigneeId"),
        priority: get("priority"),
        hook: get("hook"),
        recurrence: { every: recurrence, count: Number(get("recurrenceCount") || 1) },
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Đã tạo");
      onDone();
      if (openStudio) router.push(`/studio/${res.data.id}`);
      else router.refresh();
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        submit(new FormData(e.currentTarget), submitter?.value === "studio");
      }}
      className="grid gap-4 md:grid-cols-2"
    >
      <Field label="Tiêu đề / Topic *" htmlFor="title" error={errors.title} className="md:col-span-2">
        <Input id="title" name="title" required minLength={2} placeholder="VD: Gửi 21kg sang Mỹ: biển hay bay?" />
      </Field>
      <Field label="Hook" htmlFor="hook" className="md:col-span-2">
        <Input id="hook" name="hook" placeholder="Câu mở đầu giữ chân người xem" />
      </Field>
      <Field label="Content Pillar" htmlFor="pillarId">
        <Select id="pillarId" name="pillarId" value={pillarId} onChange={(e) => setPillarId(e.target.value)}>
          <option value="">— Chọn pillar —</option>
          {lookups.pillars.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code}. {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Content Angle" htmlFor="angleId">
        <Select id="angleId" name="angleId" disabled={!pillarId}>
          <option value="">{pillarId ? "— Chọn angle —" : "Chọn pillar trước"}</option>
          {angles.map((a) => (
            <option key={a.id} value={a.id}>
              {a.code ? `${a.code} ` : ""}
              {a.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Campaign" htmlFor="campaignId">
        <Select id="campaignId" name="campaignId">
          <option value="">— Không thuộc campaign —</option>
          {lookups.campaigns.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Funnel Stage" htmlFor="funnelStage">
        <Select id="funnelStage" name="funnelStage">
          <option value="">—</option>
          {FUNNEL_STAGES.map((f) => (
            <option key={f.key} value={f.key}>{f.label}</option>
          ))}
        </Select>
      </Field>
      <Field label="Format" htmlFor="format">
        <Select id="format" name="format" defaultValue="Post">
          {CONTENT_FORMATS.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </Select>
      </Field>
      <Field label="Loại nội dung (Studio)" htmlFor="contentType">
        <Select id="contentType" name="contentType" defaultValue="facebook_caption">
          {CONTENT_TYPES.map((t) => (
            <option key={t.key} value={t.key}>{t.label}</option>
          ))}
        </Select>
      </Field>
      <Field label="Nền tảng" className="md:col-span-2">
        <ToggleChips
          options={lookups.platforms.filter((p) => p.active).map((p) => ({ value: p.key, label: p.name }))}
          value={platforms}
          onChange={setPlatforms}
        />
      </Field>
      <Field label="Thị trường" className="md:col-span-2">
        <ToggleChips options={lookups.markets.map((m) => ({ value: m.key, label: m.name }))} value={markets} onChange={setMarkets} />
      </Field>
      <div className="grid grid-cols-2 gap-3 md:col-span-2 md:grid-cols-4">
        <Field label="Ngày đăng" htmlFor="publishDate" error={errors.publishDate}>
          <Input id="publishDate" name="publishDate" type="date" defaultValue={defaultDate} />
        </Field>
        <Field label="Giờ đăng" htmlFor="publishTime" error={errors.publishTime}>
          <Input id="publishTime" name="publishTime" type="time" />
        </Field>
        <Field label="Bắt đầu" htmlFor="startDate">
          <Input id="startDate" name="startDate" type="date" />
        </Field>
        <Field label="Deadline" htmlFor="deadline">
          <Input id="deadline" name="deadline" type="date" />
        </Field>
      </div>
      <Field label="Người phụ trách" htmlFor="assigneeId">
        <Select id="assigneeId" name="assigneeId">
          <option value="">Tôi</option>
          {lookups.users.filter((u) => u.active).map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Ưu tiên" htmlFor="priority">
        <Select id="priority" name="priority" defaultValue="medium">
          {PRIORITIES.map((p) => (
            <option key={p.key} value={p.key}>{p.label}</option>
          ))}
        </Select>
      </Field>
      <Field label="Lặp lại (Recurring Content)" htmlFor="recurrence" hint="Tạo nhiều bản theo chu kỳ, dời đều ngày đăng/deadline">
        <Select id="recurrence" value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
          <option value="none">Không lặp</option>
          <option value="weekly">Hằng tuần</option>
          <option value="biweekly">2 tuần/lần</option>
          <option value="monthly">Hằng tháng</option>
        </Select>
      </Field>
      <Field label="Số lần" htmlFor="recurrenceCount">
        <Input id="recurrenceCount" name="recurrenceCount" type="number" min={1} max={52} defaultValue={4} disabled={recurrence === "none"} />
      </Field>
      <DialogFooter className="md:col-span-2">
        <Button type="submit" variant="outline" value="stay" disabled={pending}>
          Tạo
        </Button>
        <Button type="submit" value="studio" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Tạo & mở Studio
        </Button>
      </DialogFooter>
    </form>
  );
}
