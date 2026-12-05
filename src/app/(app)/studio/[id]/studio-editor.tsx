"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle, BadgeCheck, ChevronLeft, Clapperboard, Copy, Download, ExternalLink, FileText, History,
  ListChecks, Loader2, MessageSquare, MonitorSmartphone, Palette, Save, TrendingUp, Activity,
} from "lucide-react";
import type { ContentDetail } from "@/lib/data/content";
import type { Jsonify } from "@/lib/jsonify";
import type { LookupsClient } from "@/lib/lookups-client";
import type { Permission } from "@/lib/rbac";
import type { ScriptScene } from "@/lib/db/schema";
import { updateContent, moveContent, saveRevision, duplicateContent } from "@/server/content";
import { CONTENT_TYPES } from "@/lib/constants";
import { FORMULAS, findForbiddenTerms, type FormulaKey } from "@/lib/formulas";
import { contentCode, cn } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/feedback";
import { ApprovalBadge } from "@/components/shared/content-bits";
import { HexBadge } from "@/components/ui/badge";
import { ScriptEditor } from "./script-editor";
import { PlanningPanel } from "./planning-panel";
import { ApprovalPanel, RequestApprovalDialog } from "./approval-panel";
import { ChecklistTab, CommentsTab, AttachmentsBlock, ActivityTab } from "./collab-tabs";
import { VersionsTab } from "./versions-tab";
import { PlatformVersionsTab } from "./platform-versions-tab";
import { PerformanceTab } from "./performance-tab";
import { buildExport } from "./export";

export type Detail = Jsonify<ContentDetail>;
export type Item = Detail["item"];

type Draft = Pick<
  Item,
  | "title" | "hook" | "caption" | "cta" | "hashtags" | "script" | "designBrief" | "motionBrief" | "referenceLink" | "footageLink"
  | "contentType" | "formula" | "pillarId" | "angleId" | "campaignId" | "topic" | "insight" | "objective" | "funnelStage"
  | "markets" | "platforms" | "format" | "assigneeId" | "designerId" | "editorId" | "startDate" | "deadline" | "publishDate"
  | "publishTime" | "priority" | "feedback" | "publishedUrl" | "performanceNote" | "notes" | "verificationNote"
>;
export type DraftKey = keyof Draft;

const DRAFT_KEYS: DraftKey[] = [
  "title", "hook", "caption", "cta", "hashtags", "script", "designBrief", "motionBrief", "referenceLink", "footageLink",
  "contentType", "formula", "pillarId", "angleId", "campaignId", "topic", "insight", "objective", "funnelStage", "markets",
  "platforms", "format", "assigneeId", "designerId", "editorId", "startDate", "deadline", "publishDate", "publishTime",
  "priority", "feedback", "publishedUrl", "performanceNote", "notes", "verificationNote",
];

type SaveState = { kind: "idle" | "dirty" | "saving" | "saved" | "error"; at?: string; error?: string };

export function StudioEditor({
  detail,
  lookups,
  permissions,
  currentUserId,
  forbiddenTerms,
  guidelines,
  pillarContext,
  initialTab,
}: {
  detail: Detail;
  lookups: LookupsClient;
  permissions: Permission[];
  currentUserId: string;
  forbiddenTerms: string[];
  guidelines: { id: string; title: string; body: string; section: string; verification: string }[];
  pillarContext: (LookupsClient["pillars"][number] & { angle: LookupsClient["angles"][number] | null }) | null;
  initialTab: string;
}) {
  const router = useRouter();
  const item = detail.item;
  const can = useCallback((p: Permission) => permissions.includes(p), [permissions]);
  const editable = can("content.edit");

  const initial = useMemo(() => Object.fromEntries(DRAFT_KEYS.map((k) => [k, item[k]])) as Draft, [item]);
  const [draft, setDraft] = useState<Draft>(initial);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const saved = useRef<Draft>(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [, startTransition] = useTransition();

  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const patch: Record<string, unknown> = {};
    for (const k of DRAFT_KEYS) {
      if (JSON.stringify(draftRef.current[k]) !== JSON.stringify(saved.current[k])) {
        const v = draftRef.current[k];
        patch[k] = v === null ? "" : v;
      }
    }
    if (Object.keys(patch).length === 0) {
      setSave((s) => (s.kind === "dirty" ? { kind: "saved", at: s.at } : s));
      return;
    }
    setSave({ kind: "saving" });
    const snapshot = { ...draftRef.current };
    const res = await updateContent(item.id, patch);
    if (res.ok) {
      saved.current = snapshot;
      setSave({ kind: "saved", at: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) });
      if (res.data.approvalReset) {
        toast.warning("Nội dung đã thay đổi sau khi gửi duyệt/được duyệt — cần gửi duyệt lại trước khi lên lịch.");
        router.refresh();
      }
    } else {
      setSave({ kind: "error", error: res.error });
      toast.error(res.error);
    }
  }, [item.id, router]);

  const set = useCallback(
    <K extends DraftKey>(key: K, value: Draft[K]) => {
      if (!editable) return;
      setDraft((d) => ({ ...d, [key]: value }));
      setSave((s) => ({ kind: "dirty", at: s.at }));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => startTransition(() => flush()), 1200);
    },
    [editable, flush],
  );

  // Save on Ctrl+S and before leaving
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        startTransition(() => flush());
      }
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (timer.current) {
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onUnload);
      if (timer.current) void flush();
    };
  }, [flush]);

  const forbiddenHits = useMemo(
    () => findForbiddenTerms([draft.title, draft.hook, draft.caption, draft.cta, ...(draft.script ?? []).map((s) => `${s.voiceOver} ${s.onScreenText}`)].join("\n"), forbiddenTerms),
    [draft.title, draft.hook, draft.caption, draft.cta, draft.script, forbiddenTerms],
  );

  const status = lookups.statuses.find((s) => s.key === item.status);
  const pendingRequest = detail.approvals.find((a) => a.status === "pending");
  const isVideo = ["tiktok_script", "reels_script"].includes(draft.contentType) || ["Reel", "Video", "Motion"].includes(draft.format ?? "");

  const changeStatus = (next: string) =>
    startTransition(async () => {
      await flush();
      const res = await moveContent(item.id, next);
      if (res.ok) {
        toast.success(res.message ?? "Đã cập nhật trạng thái");
        router.refresh();
      } else toast.error(res.error);
    });

  const download = (kind: "md" | "txt") => {
    const { filename, text } = buildExport(kind, { ...item, ...draft }, lookups);
    const blob = new Blob([text], { type: kind === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href="/calendar" className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-3.5" /> Content Calendar
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{contentCode(item.seq)}</span>
            <HexBadge color={status?.color ?? "#64748b"}>{status?.label ?? item.status}</HexBadge>
            <ApprovalBadge value={item.approvalStatus} />
            {item.publishDate ? (
              <span className="text-xs text-muted-foreground">Đăng {formatDate(item.publishDate, true)} {item.publishTime ?? ""}</span>
            ) : null}
            <SaveIndicator state={save} />
          </div>
          <input
            aria-label="Tiêu đề nội dung"
            value={draft.title}
            readOnly={!editable}
            onChange={(e) => set("title", e.target.value)}
            onBlur={() => startTransition(() => flush())}
            className="mt-1.5 w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-xl font-semibold tracking-tight hover:border-input focus:border-ring focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {can("content.move") ? (
            <Select aria-label="Trạng thái" value={item.status} onChange={(e) => changeStatus(e.target.value)} className="h-8 w-auto text-xs">
              {lookups.statuses.map((s) => (
                <option key={s.key} value={s.key} disabled={s.key === "approved" || (s.requiresApproval && item.approvalStatus !== "approved")}>
                  {s.label}
                  {s.requiresApproval && item.approvalStatus !== "approved" ? " (cần duyệt)" : ""}
                </option>
              ))}
            </Select>
          ) : null}
          {editable ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                startTransition(async () => {
                  await flush();
                  const note = prompt("Ghi chú cho phiên bản (không bắt buộc):") ?? undefined;
                  const r = await saveRevision(item.id, note);
                  if (r.ok) {
                    toast.success(r.message);
                    router.refresh();
                  } else toast.error(r.error);
                })
              }
            >
              <Save /> Lưu phiên bản
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => download("md")}><Download /> .md</Button>
          <Button variant="outline" size="sm" onClick={() => download("txt")}><Download /> .txt</Button>
          {can("content.create") ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                startTransition(async () => {
                  const r = await duplicateContent(item.id);
                  if (r.ok) {
                    toast.success(r.message);
                    router.push(`/studio/${r.data.id}`);
                  } else toast.error(r.error);
                })
              }
            >
              <Copy /> Nhân bản
            </Button>
          ) : null}
          {can("approval.request") && !pendingRequest ? (
            <RequestApprovalDialog contentId={item.id} lookups={lookups} beforeOpen={flush} />
          ) : null}
        </div>
      </div>

      {forbiddenHits.length > 0 ? (
        <Notice tone="danger" className="mb-3 flex items-center gap-2">
          <AlertTriangle className="size-4" /> Nội dung có từ ngữ vi phạm nguyên tắc claim: <b>{forbiddenHits.join(", ")}</b>. Sửa trước khi gửi duyệt.
        </Notice>
      ) : null}
      {item.verificationNote ? (
        <Notice tone="warning" className="mb-3">
          <b>Cần xác minh trước khi đăng:</b> {item.verificationNote}
        </Notice>
      ) : null}
      {pendingRequest || item.approvalStatus !== "none" ? (
        <ApprovalPanel detail={detail} lookups={lookups} canDecide={can("approval.decide")} currentUserId={currentUserId} />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Tabs defaultValue={initialTab} className="min-w-0">
          <TabsList>
            <TabsTrigger value="copy"><FileText /> Nội dung</TabsTrigger>
            <TabsTrigger value="script"><Clapperboard /> Script{(draft.script?.length ?? 0) > 0 ? ` (${draft.script.length})` : ""}</TabsTrigger>
            <TabsTrigger value="brief"><Palette /> Brief & Asset</TabsTrigger>
            <TabsTrigger value="platforms"><MonitorSmartphone /> Đa nền tảng{detail.versions.length ? ` (${detail.versions.length})` : ""}</TabsTrigger>
            <TabsTrigger value="checklist"><ListChecks /> Checklist{detail.checklist.length ? ` (${detail.checklist.filter((c) => c.done).length}/${detail.checklist.length})` : ""}</TabsTrigger>
            <TabsTrigger value="discussion"><MessageSquare /> Thảo luận{detail.comments.length ? ` (${detail.comments.length})` : ""}</TabsTrigger>
            <TabsTrigger value="versions"><History /> Phiên bản{detail.revisions.length ? ` (${detail.revisions.length})` : ""}</TabsTrigger>
            <TabsTrigger value="performance"><TrendingUp /> Performance</TabsTrigger>
            <TabsTrigger value="activity"><Activity /> Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="copy" className="pt-4">
            <CopyTab draft={draft} set={set} editable={editable} isVideo={isVideo} />
          </TabsContent>
          <TabsContent value="script" className="pt-4">
            <ScriptEditor scenes={draft.script ?? []} onChange={(s) => set("script", s as ScriptScene[])} editable={editable} />
          </TabsContent>
          <TabsContent value="brief" className="space-y-4 pt-4">
            <Card>
              <CardBody className="grid gap-4 md:grid-cols-2">
                <Field label="Design Brief (poster / carousel / thumbnail)" htmlFor="designBrief" className="md:col-span-2">
                  <Textarea id="designBrief" rows={7} value={draft.designBrief ?? ""} readOnly={!editable} onChange={(e) => set("designBrief", e.target.value)} placeholder={"Mục tiêu · Thông điệp chính · Text trên ảnh · Bố cục · Hình ảnh thật cần dùng · Kích thước · Deadline"} />
                </Field>
                <Field label="Motion Graphic Brief" htmlFor="motionBrief" className="md:col-span-2">
                  <Textarea id="motionBrief" rows={5} value={draft.motionBrief ?? ""} readOnly={!editable} onChange={(e) => set("motionBrief", e.target.value)} placeholder="Nhịp dựng, hiệu ứng, số liệu cần animate, âm thanh…" />
                </Field>
                <Field label="Reference Link" htmlFor="referenceLink">
                  <Input id="referenceLink" type="url" value={draft.referenceLink ?? ""} readOnly={!editable} onChange={(e) => set("referenceLink", e.target.value)} placeholder="https://" />
                </Field>
                <Field label="Footage (Google Drive)" htmlFor="footageLink" hint="Ưu tiên link Drive cho file dung lượng lớn">
                  <Input id="footageLink" type="url" value={draft.footageLink ?? ""} readOnly={!editable} onChange={(e) => set("footageLink", e.target.value)} placeholder="https://drive.google.com/…" />
                </Field>
              </CardBody>
            </Card>
            <AttachmentsBlock contentId={item.id} attachments={detail.attachments} editable={editable} />
          </TabsContent>
          <TabsContent value="platforms" className="pt-4">
            <PlatformVersionsTab contentId={item.id} versions={detail.versions} lookups={lookups} editable={editable} base={{ hook: draft.hook, caption: draft.caption, cta: draft.cta, hashtags: draft.hashtags }} />
          </TabsContent>
          <TabsContent value="checklist" className="pt-4">
            <ChecklistTab contentId={item.id} items={detail.checklist} editable={editable} canToggle={can("content.move")} />
          </TabsContent>
          <TabsContent value="discussion" className="pt-4">
            <CommentsTab contentId={item.id} comments={detail.comments} lookups={lookups} />
          </TabsContent>
          <TabsContent value="versions" className="pt-4">
            <VersionsTab contentId={item.id} revisions={detail.revisions} current={draft} lookups={lookups} editable={editable} />
          </TabsContent>
          <TabsContent value="performance" className="pt-4">
            <PerformanceTab contentId={item.id} metrics={detail.metrics} lookups={lookups} platforms={draft.platforms} canEdit={can("metrics.edit")} performanceNote={draft.performanceNote} setNote={(v) => set("performanceNote", v)} />
          </TabsContent>
          <TabsContent value="activity" className="pt-4">
            <ActivityTab activity={detail.activity} lookups={lookups} />
          </TabsContent>
        </Tabs>

        <aside className="space-y-4">
          <PlanningPanel draft={draft} set={set} editable={editable} lookups={lookups} />
          <GuidelinesCard pillarContext={pillarContext} guidelines={guidelines} />
          {item.publishedUrl ? (
            <Button asChild variant="outline" className="w-full">
              <a href={item.publishedUrl} target="_blank" rel="noopener noreferrer"><ExternalLink /> Mở bài đã đăng</a>
            </Button>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const map = {
    idle: null,
    dirty: <span className="text-xs text-muted-foreground">Chưa lưu…</span>,
    saving: <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Đang lưu</span>,
    saved: <span className="inline-flex items-center gap-1 text-xs text-success"><BadgeCheck className="size-3" /> Đã lưu {state.at}</span>,
    error: <span className="text-xs text-danger" title={state.error}>Lỗi lưu — thử lại (Ctrl+S)</span>,
  };
  return <span aria-live="polite">{map[state.kind]}</span>;
}

function CopyTab({
  draft,
  set,
  editable,
  isVideo,
}: {
  draft: Draft;
  set: <K extends DraftKey>(key: K, value: Draft[K]) => void;
  editable: boolean;
  isVideo: boolean;
}) {
  const formula = (draft.formula ?? "") as FormulaKey | "";
  const insertScaffold = () => {
    if (!formula) return;
    const scaffold = FORMULAS[formula].scaffold.join("\n\n");
    set("caption", draft.caption ? `${draft.caption}\n\n${scaffold}` : scaffold);
  };
  const len = draft.caption?.length ?? 0;
  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="grid gap-4 md:grid-cols-3">
          <Field label="Loại nội dung" htmlFor="contentType">
            <Select id="contentType" value={draft.contentType} disabled={!editable} onChange={(e) => set("contentType", e.target.value)}>
              {CONTENT_TYPES.map((t) => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Công thức viết" htmlFor="formula" hint={formula ? FORMULAS[formula].description : "AIDA · PAS · BAB · FAB · Storytelling · 4U"}>
            <Select id="formula" value={formula} disabled={!editable} onChange={(e) => set("formula", e.target.value || null)}>
              <option value="">— Không dùng —</option>
              {Object.entries(FORMULAS).map(([k, f]) => (
                <option key={k} value={k}>{f.label}</option>
              ))}
            </Select>
          </Field>
          <div className="flex items-end">
            <Button type="button" variant="outline" size="sm" disabled={!formula || !editable} onClick={insertScaffold}>
              Chèn khung công thức vào caption
            </Button>
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardBody className="space-y-4">
          <Field label="Hook" htmlFor="hook" hint="1 câu, cụ thể (con số, tuyến, tình huống thật). Tránh câu chung chung.">
            <Textarea id="hook" rows={2} value={draft.hook ?? ""} readOnly={!editable} onChange={(e) => set("hook", e.target.value)} />
          </Field>
          <Field
            label={isVideo ? "Caption đăng kèm video" : draft.contentType === "website_article" ? "Bài viết" : "Caption / Copy"}
            htmlFor="caption"
            hint={`${len.toLocaleString("vi-VN")} ký tự${len > 2200 ? " · Dài hơn giới hạn caption TikTok (2.200)" : ""}`}
          >
            <Textarea id="caption" rows={draft.contentType === "website_article" ? 22 : 14} value={draft.caption ?? ""} readOnly={!editable} onChange={(e) => set("caption", e.target.value)} className="font-[450]" />
          </Field>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="CTA" htmlFor="cta" hint="Hành động cụ thể: inbox, form, hotline, yêu cầu báo giá">
              <Textarea id="cta" rows={2} value={draft.cta ?? ""} readOnly={!editable} onChange={(e) => set("cta", e.target.value)} />
            </Field>
            <Field label="Hashtag" htmlFor="hashtags">
              <Textarea id="hashtags" rows={2} value={draft.hashtags ?? ""} readOnly={!editable} onChange={(e) => set("hashtags", e.target.value)} placeholder="#SGP #GuiHangDiMy" />
            </Field>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function GuidelinesCard({
  pillarContext,
  guidelines,
}: {
  pillarContext: (LookupsClient["pillars"][number] & { angle: LookupsClient["angles"][number] | null }) | null;
  guidelines: { id: string; title: string; body: string; section: string; verification: string }[];
}) {
  const tone = guidelines.filter((g) => g.section === "personality").slice(0, 1);
  const rules = guidelines.filter((g) => g.section === "guidelines" && /claim/i.test(g.title));
  return (
    <Card>
      <CardHeader title="Định hướng viết" description="Từ Brand Knowledge & Strategy" />
      <CardBody className="space-y-3 text-xs">
        {pillarContext ? (
          <div>
            <p className="font-medium">{pillarContext.code}. {pillarContext.name}</p>
            {pillarContext.angle ? (
              <p className="mt-1 text-muted-foreground">
                <b>Angle:</b> {pillarContext.angle.name}
                {pillarContext.angle.touchpoint ? <><br /><b>Điểm chạm:</b> {pillarContext.angle.touchpoint}</> : null}
                {pillarContext.angle.cta ? <><br /><b>CTA gợi ý:</b> {pillarContext.angle.cta}</> : null}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-muted-foreground">Chưa gắn pillar — mọi nội dung cần một vai trò rõ trong customer journey.</p>
        )}
        {tone.map((t) => (
          <details key={t.id} className="rounded border px-2 py-1.5">
            <summary className="cursor-pointer font-medium">{t.title}</summary>
            <p className="mt-1 whitespace-pre-line text-muted-foreground">{t.body}</p>
          </details>
        ))}
        {rules.length > 0 ? (
          <details className="rounded border px-2 py-1.5" open>
            <summary className="cursor-pointer font-medium">Nguyên tắc claim ({rules.length})</summary>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
              {rules.map((r) => (
                <li key={r.id}>{r.body}</li>
              ))}
            </ul>
          </details>
        ) : null}
        <Link href="/brand" className={cn("inline-block text-primary hover:underline")}>Mở Brand Knowledge →</Link>
      </CardBody>
    </Card>
  );
}

