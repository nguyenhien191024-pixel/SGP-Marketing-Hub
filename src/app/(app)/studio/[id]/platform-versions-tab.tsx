"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import type { LookupsClient } from "@/lib/lookups-client";
import { deletePlatformVersion, upsertPlatformVersion } from "@/server/content";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/feedback";
import type { Detail } from "./studio-editor";

type Base = { hook: string | null; caption: string | null; cta: string | null; hashtags: string | null };

export function PlatformVersionsTab({ contentId, versions, lookups, editable, base }: { contentId: string; versions: Detail["versions"]; lookups: LookupsClient; editable: boolean; base: Base }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const used = new Set(versions.map((v) => v.platform));
  const available = lookups.platforms.filter((p) => !used.has(p.key));
  const [adding, setAdding] = useState(available[0]?.key ?? "");

  return (
    <div className="space-y-4">
      <Notice tone="info">
        Một ý tưởng — nhiều phiên bản theo hành vi từng nền tảng: TikTok (khám phá, giải thích nhanh), Facebook (niềm tin, case thật, kéo inbox), Website (thông tin chính thức, SEO, form báo giá).
      </Notice>
      {versions.map((v) => (
        <VersionCard key={v.id} contentId={contentId} version={v} lookups={lookups} editable={editable} />
      ))}
      {editable && available.length > 0 ? (
        <Card>
          <CardBody className="flex flex-wrap items-end gap-2">
            <Field label="Thêm phiên bản cho nền tảng" htmlFor="newPlatform">
              <Select id="newPlatform" value={adding} onChange={(e) => setAdding(e.target.value)} className="w-56">
                {available.map((p) => <option key={p.key} value={p.key}>{p.name}{p.active ? "" : " (chưa kích hoạt)"}</option>)}
              </Select>
            </Field>
            <Button
              variant="outline"
              onClick={() =>
                startTransition(async () => {
                  const r = await upsertPlatformVersion(contentId, null, {
                    platform: adding,
                    hook: base.hook ?? "",
                    caption: base.caption ?? "",
                    cta: base.cta ?? "",
                    hashtags: base.hashtags ?? "",
                  });
                  if (r.ok) {
                    toast.success("Đã tạo phiên bản từ nội dung gốc — chỉnh lại cho phù hợp nền tảng");
                    router.refresh();
                  } else toast.error(r.error);
                })
              }
            >
              <Plus /> Tạo từ nội dung gốc
            </Button>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

function VersionCard({ contentId, version, lookups, editable }: { contentId: string; version: Detail["versions"][number]; lookups: LookupsClient; editable: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState({
    hook: version.hook ?? "",
    caption: version.caption ?? "",
    cta: version.cta ?? "",
    hashtags: version.hashtags ?? "",
    publishDate: version.publishDate ?? "",
    publishTime: version.publishTime ?? "",
    publishedUrl: version.publishedUrl ?? "",
  });
  const p = lookups.platforms.find((x) => x.key === version.platform);
  return (
    <Card>
      <CardHeader
        title={p?.name ?? version.platform}
        description={`${v.caption.length.toLocaleString("vi-VN")} ký tự`}
        action={
          editable ? (
            <>
              <Button size="sm" disabled={pending} onClick={() => startTransition(async () => {
                const r = await upsertPlatformVersion(contentId, version.id, { platform: version.platform, ...v });
                if (r.ok) toast.success(r.message);
                else toast.error(r.error);
                router.refresh();
              })}>Lưu</Button>
              <Button size="icon-sm" variant="ghost" aria-label="Xoá phiên bản" onClick={() => confirm("Xoá phiên bản này?") && startTransition(async () => { await deletePlatformVersion(version.id); router.refresh(); })}><Trash2 /></Button>
            </>
          ) : null
        }
      />
      <CardBody className="grid gap-3 md:grid-cols-2">
        <Field label="Hook" className="md:col-span-2"><Input value={v.hook} readOnly={!editable} onChange={(e) => setV({ ...v, hook: e.target.value })} /></Field>
        <Field label="Caption" className="md:col-span-2"><Textarea rows={8} value={v.caption} readOnly={!editable} onChange={(e) => setV({ ...v, caption: e.target.value })} /></Field>
        <Field label="CTA"><Input value={v.cta} readOnly={!editable} onChange={(e) => setV({ ...v, cta: e.target.value })} /></Field>
        <Field label="Hashtag"><Input value={v.hashtags} readOnly={!editable} onChange={(e) => setV({ ...v, hashtags: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày đăng"><Input type="date" value={v.publishDate} readOnly={!editable} onChange={(e) => setV({ ...v, publishDate: e.target.value })} /></Field>
          <Field label="Giờ"><Input type="time" value={v.publishTime} readOnly={!editable} onChange={(e) => setV({ ...v, publishTime: e.target.value })} /></Field>
        </div>
        <Field label="Published URL"><Input type="url" value={v.publishedUrl} readOnly={!editable} onChange={(e) => setV({ ...v, publishedUrl: e.target.value })} /></Field>
      </CardBody>
    </Card>
  );
}
