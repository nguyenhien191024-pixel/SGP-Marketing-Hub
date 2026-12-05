"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { ROLE_LABELS, ROLES } from "@/lib/rbac";
import { createUser, deleteStatus, importWorkspaceFile, saveForbiddenTerms, saveMarket, savePlatform, saveStatus, saveTheme, updateUser } from "@/server/settings";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/input";
import { EntityFormDialog } from "@/components/shared/entity-form";

const roleOptions = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));
const yesNo = [{ value: "true", label: "Có" }, { value: "false", label: "Không" }];
const bool = (v: unknown) => v === true || v === "true";

export function UserButton({ user }: { user?: { id: string; name: string; email: string; role: string; active: boolean } }) {
  if (!user) {
    return (
      <EntityFormDialog
        title="Thêm thành viên"
        description="Mật khẩu tạm tối thiểu 10 ký tự. Gửi cho thành viên qua kênh nội bộ an toàn, không gửi qua chat công khai."
        fields={[
          { name: "name", label: "Họ tên", required: true },
          { name: "email", label: "Email", type: "email", required: true },
          { name: "role", label: "Vai trò", type: "select", required: true, options: roleOptions },
          { name: "password", label: "Mật khẩu tạm", type: "password", required: true },
        ]}
        initial={{ role: "content_creator" }}
        submit={(v) => createUser(v)}
        trigger={<Button size="sm"><UserPlus /> Thêm thành viên</Button>}
        size="md"
      />
    );
  }
  return (
    <EntityFormDialog
      title={`Sửa ${user.email}`}
      fields={[
        { name: "name", label: "Họ tên", required: true },
        { name: "role", label: "Vai trò", type: "select", required: true, options: roleOptions },
        { name: "active", label: "Đang hoạt động", type: "select", required: true, options: yesNo },
        { name: "password", label: "Đặt lại mật khẩu (để trống nếu giữ nguyên)", type: "password" },
      ]}
      initial={{ ...user, active: String(user.active) }}
      submit={(v) => updateUser(user.id, { ...v, active: bool(v.active), password: v.password || undefined })}
      trigger={<Button size="icon" variant="ghost" aria-label={`Sửa ${user.name}`}><Pencil /></Button>}
      size="md"
    />
  );
}

export function StatusButton({ status, nextOrder }: { status?: { key: string; label: string; color: string; sortOrder: number; isDone: boolean; isSystem: boolean }; nextOrder?: number }) {
  return (
    <EntityFormDialog
      title={status ? `Sửa trạng thái “${status.label}”` : "Thêm trạng thái"}
      fields={[
        { name: "key", label: "Key", required: true, hint: status ? "Không đổi được key" : "vd: video_shooting" },
        { name: "label", label: "Tên hiển thị", required: true },
        { name: "color", label: "Màu", type: "color" },
        { name: "sortOrder", label: "Thứ tự", type: "number" },
        ...(status?.isSystem ? [] : [{ name: "isDone", label: "Tính là hoàn tất (không báo quá hạn)", type: "select" as const, required: true, options: yesNo }]),
      ]}
      initial={status ? { ...status, isDone: String(status.isDone) } : { color: "#64748b", sortOrder: nextOrder ?? 100, isDone: "false" }}
      submit={(v) => saveStatus(status?.key ?? null, { ...v, key: status?.key ?? v.key, isDone: bool(v.isDone) })}
      trigger={status ? <Button size="icon" variant="ghost" aria-label={`Sửa ${status.label}`}><Pencil /></Button> : <Button size="sm"><Plus /> Thêm trạng thái</Button>}
      size="md"
    />
  );
}

export function StatusDelete({ statusKey, label }: { statusKey: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={`Xoá ${label}`}
      disabled={pending}
      onClick={() => {
        if (!confirm(`Xoá trạng thái “${label}”?`)) return;
        start(async () => {
          const res = await deleteStatus(statusKey);
          if (res.ok) {
            toast.success(res.message ?? "Đã xoá");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <Trash2 />
    </Button>
  );
}

export function PlatformButton({ platform }: { platform?: { key: string; name: string; color: string; active: boolean; accountName: string | null; accountUrl: string | null } }) {
  return (
    <EntityFormDialog
      title={platform ? `Sửa ${platform.name}` : "Thêm nền tảng"}
      fields={[
        { name: "key", label: "Key", required: true, hint: platform ? "Không đổi được key" : "vd: linkedin" },
        { name: "name", label: "Tên", required: true },
        { name: "color", label: "Màu", type: "color" },
        { name: "active", label: "Đang dùng", type: "select", required: true, options: yesNo },
        { name: "accountName", label: "Tên tài khoản/Page" },
        { name: "accountUrl", label: "Link tài khoản", type: "url" },
      ]}
      initial={platform ? { ...platform, active: String(platform.active) } : { color: "#64748b", active: "true" }}
      submit={(v) => savePlatform(platform?.key ?? null, { ...v, key: platform?.key ?? v.key, active: bool(v.active) })}
      trigger={platform ? <Button size="icon" variant="ghost" aria-label={`Sửa ${platform.name}`}><Pencil /></Button> : <Button size="sm" variant="outline"><Plus /> Nền tảng</Button>}
      size="md"
    />
  );
}

export function MarketButton({ market }: { market?: { key: string; name: string; region: string | null; active: boolean } }) {
  return (
    <EntityFormDialog
      title={market ? `Sửa ${market.name}` : "Thêm thị trường"}
      fields={[
        { name: "key", label: "Key", required: true, hint: market ? "Không đổi được key" : "vd: ca, nz" },
        { name: "name", label: "Tên", required: true },
        { name: "region", label: "Khu vực" },
        { name: "active", label: "Đang dùng", type: "select", required: true, options: yesNo },
      ]}
      initial={market ? { ...market, active: String(market.active) } : { active: "true" }}
      submit={(v) => saveMarket(market?.key ?? null, { ...v, key: market?.key ?? v.key, active: bool(v.active) })}
      trigger={market ? <Button size="icon" variant="ghost" aria-label={`Sửa ${market.name}`}><Pencil /></Button> : <Button size="sm" variant="outline"><Plus /> Thị trường</Button>}
      size="md"
    />
  );
}

export function ThemeForm({ initial, disabled }: { initial: { primary: string; sky: string; accent: string; verified: boolean; note: string }; disabled: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const swatch = (k: "primary" | "sky" | "accent", label: string) => (
    <Field label={label} htmlFor={`t-${k}`}>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={label} disabled={disabled} className="h-9 w-11 cursor-pointer rounded border border-input bg-surface p-1" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
        <Input id={`t-${k}`} className="font-mono" disabled={disabled} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
      </div>
    </Field>
  );
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveTheme(v);
          if (res.ok) {
            toast.success(res.message ?? "Đã lưu");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {swatch("primary", "Deep Blue (Primary)")}
        {swatch("sky", "Sky Blue")}
        {swatch("accent", "Orange (Accent)")}
      </div>
      <div className="flex h-10 overflow-hidden rounded-md border" aria-hidden>
        <div className="flex-[3]" style={{ background: v.primary }} />
        <div className="flex-[2]" style={{ background: v.sky }} />
        <div className="flex-1" style={{ background: v.accent }} />
        <div className="flex-[2] bg-white" />
      </div>
      <Field label="Ghi chú nguồn màu" htmlFor="t-note">
        <Input id="t-note" disabled={disabled} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="VD: Lấy từ file logo vector do SGP cung cấp" />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={v.verified} disabled={disabled} onChange={(e) => setV({ ...v, verified: e.target.checked })} /> Đã đối chiếu với logo/brand guideline chính thức
      </label>
      {!disabled ? <Button type="submit" disabled={pending}>Lưu màu thương hiệu</Button> : null}
    </form>
  );
}

export function ForbiddenTermsForm({ initial, disabled }: { initial: string; disabled: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveForbiddenTerms({ terms: text });
          if (res.ok) {
            toast.success(res.message ?? "Đã lưu");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <Field label="Mỗi dòng một cụm từ" htmlFor="terms">
        <Textarea id="terms" rows={12} disabled={disabled} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {!disabled ? <Button type="submit" disabled={pending}>Lưu quy tắc</Button> : null}
    </form>
  );
}

export function WorkspaceImportForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await importWorkspaceFile(fd);
          if (res.ok) {
            toast.success(res.message ?? "Đã nạp");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <input type="file" name="file" accept="application/json,.json" required aria-label="File workspace JSON" className="text-xs file:mr-2 file:rounded-md file:border file:border-input file:bg-surface file:px-2.5 file:py-1 file:text-xs" />
      <Button type="submit" size="sm" disabled={pending}>Nạp dữ liệu</Button>
    </form>
  );
}
