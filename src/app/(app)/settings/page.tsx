import Link from "next/link";
import { asc, desc, eq, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth/dal";
import { getDb, schema } from "@/lib/db";
import { can, ROLE_LABELS, ROLES, permissionsFor, type Role } from "@/lib/rbac";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, ColorDot } from "@/components/ui/badge";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ForbiddenTermsForm, MarketButton, PlatformButton, StatusButton, StatusDelete, ThemeForm, UserButton, WorkspaceImportForm } from "./settings-client";

export const metadata = { title: "Settings · SGP Marketing Hub" };

const TABS = [
  { key: "team", label: "Team & phân quyền", perm: "content.view" },
  { key: "workflow", label: "Workflow", perm: "content.view" },
  { key: "channels", label: "Nền tảng & thị trường", perm: "content.view" },
  { key: "brand", label: "Giao diện thương hiệu", perm: "content.view" },
  { key: "rules", label: "Quy tắc nội dung", perm: "content.view" },
  { key: "integrations", label: "Tích hợp", perm: "content.view" },
  { key: "activity", label: "Activity Log", perm: "activity.view" },
  { key: "data", label: "Dữ liệu & Backup", perm: "data.export" },
] as const;

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await requireUser();
  const sp = await searchParams;
  const tabs = TABS.filter((t) => can(user.role, t.perm as Parameters<typeof can>[1]));
  const tab = tabs.find((t) => t.key === sp.tab)?.key ?? "team";
  const manage = can(user.role, "settings.manage");
  const team = can(user.role, "team.manage");
  const db = await getDb();

  return (
    <div>
      <PageHeader title="Settings" description="Cấu hình workspace. Thay đổi được ghi vào Activity Log." />
      <nav aria-label="Mục cài đặt" className="scroll-thin mb-4 flex gap-1 overflow-x-auto border-b">
        {tabs.map((t) => (
          <Link key={t.key} href={`/settings?tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined} className={cn("-mb-px shrink-0 border-b-2 px-3 py-2 text-xs font-medium", tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      {!manage && tab !== "activity" && tab !== "data" ? <Notice tone="info" className="mb-4">Chế độ xem. Chỉ Admin được thay đổi cấu hình.</Notice> : null}
      {tab === "team" ? <TeamTab canManage={team} selfId={user.id} /> : null}
      {tab === "workflow" ? <WorkflowTab canManage={manage} /> : null}
      {tab === "channels" ? <ChannelsTab canManage={manage} /> : null}
      {tab === "brand" ? <ThemeTab canManage={manage} /> : null}
      {tab === "rules" ? <RulesTab canManage={manage} /> : null}
      {tab === "integrations" ? <IntegrationsTab /> : null}
      {tab === "activity" ? <ActivityTab q={typeof sp.q === "string" ? sp.q : ""} /> : null}
      {tab === "data" ? <DataTab isAdmin={manage} /> : null}
    </div>
  );

  async function TeamTab({ canManage, selfId }: { canManage: boolean; selfId: string }) {
    const users = await db.select().from(schema.users).orderBy(asc(schema.users.name));
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader title={`Thành viên (${users.length})`} action={canManage ? <UserButton /> : null} />
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-2/60 text-left text-muted-foreground">
                <tr>{["Tên", "Email", "Vai trò", "Trạng thái", "Đăng nhập gần nhất", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => (
                  <tr key={u.id} className={u.active ? "" : "opacity-60"}>
                    <td className="px-3 py-2 font-medium">{u.name}{u.id === selfId ? <span className="ml-1 text-muted-foreground">(bạn)</span> : null}</td>
                    <td className="px-3 py-2">{u.email}</td>
                    <td className="px-3 py-2">{ROLE_LABELS[u.role as Role] ?? u.role}</td>
                    <td className="px-3 py-2"><Badge tone={u.active ? "success" : "muted"}>{u.active ? "Hoạt động" : "Đã khoá"}</Badge></td>
                    <td className="px-3 py-2 text-muted-foreground">{formatDateTime(u.lastLoginAt)}</td>
                    <td className="px-2 py-1 text-right">{canManage ? <UserButton user={{ id: u.id, name: u.name, role: u.role, active: u.active, email: u.email }} /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Ma trận phân quyền" description="Quyền được kiểm tra ở server cho mọi thao tác; giao diện chỉ ẩn bớt nút." />
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-surface-2/60 text-muted-foreground">
                <tr>
                  <th className="sticky left-0 bg-surface-2 px-3 py-2 text-left font-medium">Quyền</th>
                  {ROLES.map((r) => <th key={r} className="px-2 py-2 font-medium">{ROLE_LABELS[r]}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {permissionsFor("admin").map((p) => (
                  <tr key={p}>
                    <td className="sticky left-0 bg-surface px-3 py-1.5 font-mono">{p}</td>
                    {ROLES.map((r) => <td key={r} className="px-2 py-1.5 text-center">{can(r, p) ? <span className="text-success" aria-label="có">●</span> : <span className="text-muted-foreground/40" aria-label="không">·</span>}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  async function WorkflowTab({ canManage }: { canManage: boolean }) {
    const statuses = await db.select().from(schema.workflowStatuses).orderBy(asc(schema.workflowStatuses.sortOrder));
    const counts = await db.select({ status: schema.contentItems.status, n: sql<number>`count(*)::int` }).from(schema.contentItems).groupBy(schema.contentItems.status);
    return (
      <Card>
        <CardHeader
          title="Các bước workflow"
          description="Trạng thái hệ thống giữ nguyên quy tắc (vd: Approved/Scheduled/Published yêu cầu đã duyệt). Trạng thái tuỳ chỉnh luôn là bước trước duyệt."
          action={canManage ? <StatusButton nextOrder={(statuses.at(-1)?.sortOrder ?? 0) + 5} /> : null}
        />
        <ul className="divide-y">
          {statuses.map((s) => (
            <li key={s.key} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="w-8 text-right font-mono text-xs text-muted-foreground">{s.sortOrder}</span>
              <ColorDot color={s.color} />
              <span className="flex-1">{s.label} <span className="font-mono text-xs text-muted-foreground">{s.key}</span></span>
              {s.isSystem ? <Badge tone="muted">Hệ thống</Badge> : <Badge tone="brand">Tuỳ chỉnh</Badge>}
              {s.requiresApproval ? <Badge tone="warning">Cần duyệt</Badge> : null}
              {s.isDone ? <Badge tone="success">Hoàn tất</Badge> : null}
              <span className="w-16 text-right text-xs tabular-nums text-muted-foreground">{counts.find((c) => c.status === s.key)?.n ?? 0} bài</span>
              {canManage ? <span className="flex"><StatusButton status={s} />{!s.isSystem ? <StatusDelete statusKey={s.key} label={s.label} /> : null}</span> : null}
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  async function ChannelsTab({ canManage }: { canManage: boolean }) {
    const [platforms, markets] = await Promise.all([
      db.select().from(schema.platforms).orderBy(asc(schema.platforms.sortOrder)),
      db.select().from(schema.markets).orderBy(asc(schema.markets.sortOrder)),
    ]);
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Nền tảng" description="Bật nền tảng mới khi đã có kế hoạch nội dung riêng cho kênh đó." action={canManage ? <PlatformButton /> : null} />
          <ul className="divide-y">
            {platforms.map((p) => (
              <li key={p.key} className="flex items-center gap-2 px-4 py-2 text-sm">
                <ColorDot color={p.color} />
                <span className="flex-1">{p.name}{p.accountName ? <span className="ml-1 text-xs text-muted-foreground">· {p.accountName}</span> : null}</span>
                <Badge tone={p.active ? "success" : "muted"}>{p.active ? "Đang dùng" : "Tắt"}</Badge>
                {canManage ? <PlatformButton platform={p} /> : null}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Thị trường" action={canManage ? <MarketButton /> : null} />
          <ul className="divide-y">
            {markets.map((m) => (
              <li key={m.key} className="flex items-center gap-2 px-4 py-2 text-sm">
                <span className="flex-1">{m.name} <span className="font-mono text-xs text-muted-foreground">{m.key}</span>{m.region ? <span className="ml-1 text-xs text-muted-foreground">· {m.region}</span> : null}</span>
                <Badge tone={m.active ? "success" : "muted"}>{m.active ? "Đang dùng" : "Tắt"}</Badge>
                {canManage ? <MarketButton market={m} /> : null}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    );
  }

  async function ThemeTab({ canManage }: { canManage: boolean }) {
    const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "theme")).limit(1);
    const theme = (row?.value ?? {}) as { primary?: string; sky?: string; accent?: string; verified?: boolean; note?: string };
    return (
      <Card className="max-w-2xl">
        <CardHeader title="Màu thương hiệu" description="Áp dụng cho toàn bộ giao diện ngay sau khi lưu." />
        <CardBody>
          {!theme.verified ? <Notice tone="warning" className="mb-4">Màu hiện tại là tạm thời [cần xác minh] — chưa đối chiếu được với logo/brand guideline chính thức của SGP. Cập nhật mã màu chính xác rồi đánh dấu “Đã xác nhận”.</Notice> : null}
          <ThemeForm initial={{ primary: theme.primary ?? "#0b3a74", sky: theme.sky ?? "#1fa3dc", accent: theme.accent ?? "#f58220", verified: Boolean(theme.verified), note: theme.note ?? "" }} disabled={!canManage} />
        </CardBody>
      </Card>
    );
  }

  async function RulesTab({ canManage }: { canManage: boolean }) {
    const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "forbidden_terms")).limit(1);
    const terms = (Array.isArray(row?.value) ? row.value : []) as string[];
    return (
      <Card className="max-w-2xl">
        <CardHeader title="Từ/cụm từ cần tránh (Claim Rules)" description="Content Studio cảnh báo khi caption, hook, script chứa các cụm này — vd: cam kết tuyệt đối, so sánh “rẻ nhất”, “bao thuế” khi chưa có chính sách xác nhận." />
        <CardBody><ForbiddenTermsForm initial={terms.join("\n")} disabled={!canManage} /></CardBody>
      </Card>
    );
  }

  function IntegrationsTab() {
    const dbMode = process.env.DATABASE_URL ? "PostgreSQL (DATABASE_URL)" : "PGlite nhúng (chỉ dùng cho phát triển)";
    const items = [
      { name: "Cơ sở dữ liệu", status: dbMode, ok: Boolean(process.env.DATABASE_URL), note: "Production cần Supabase/PostgreSQL. Xem docs/ARCHITECTURE.md." },
      { name: "Xác thực", status: process.env.AUTH_PROVIDER === "supabase" ? "Supabase Auth" : "Tài khoản nội bộ (email + mật khẩu)", ok: true, note: "Có thể chuyển sang Supabase Auth ở Phase 2." },
      { name: "Facebook Graph API", status: "Chưa kết nối", ok: false, note: "Phase 2 — cần App Review. Không tự động đăng bài." },
      { name: "TikTok API", status: "Chưa kết nối", ok: false, note: "Phase 2 — chỉ đọc số liệu, đăng bài cần duyệt thủ công." },
      { name: "Google Sheets", status: "Nhập qua CSV/XLSX", ok: true, note: "Xuất file từ Sheet → Content Calendar → Nhập. Hệ thống không ghi ngược vào Sheet gốc." },
      { name: "AI Assistant", status: "Tắt", ok: false, note: "Chưa kích hoạt API AI trả phí. Khi bật, AI chỉ dùng dữ liệu Brand Knowledge đã xác nhận." },
    ];
    return (
      <Card>
        <CardHeader title="Trạng thái tích hợp" description="Không có API key nào được lưu trong mã nguồn. Khoá bí mật đặt trong biến môi trường." />
        <ul className="divide-y">
          {items.map((i) => (
            <li key={i.name} className="grid gap-1 px-4 py-3 text-sm md:grid-cols-[14rem_16rem_1fr]">
              <span className="font-medium">{i.name}</span>
              <span><Badge tone={i.ok ? "success" : "muted"}>{i.status}</Badge></span>
              <span className="text-xs text-muted-foreground">{i.note}</span>
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  async function ActivityTab({ q }: { q: string }) {
    const rows = await db
      .select({ a: schema.activityLog, actor: schema.users.name })
      .from(schema.activityLog)
      .leftJoin(schema.users, eq(schema.users.id, schema.activityLog.actorId))
      .where(q ? sql`${schema.activityLog.summary} ilike ${"%" + q.slice(0, 100) + "%"} or ${schema.activityLog.action} ilike ${"%" + q.slice(0, 100) + "%"}` : undefined)
      .orderBy(desc(schema.activityLog.createdAt))
      .limit(300);
    return (
      <Card>
        <CardHeader
          title="Activity Log"
          description="300 thao tác gần nhất"
          action={
            <form className="flex gap-2" action="/settings">
              <input type="hidden" name="tab" value="activity" />
              <input name="q" defaultValue={q} placeholder="Lọc theo nội dung/hành động" className="h-8 w-56 rounded-md border border-input bg-surface px-2 text-xs" aria-label="Lọc activity" />
              <Button size="sm" variant="outline" type="submit">Lọc</Button>
            </form>
          }
        />
        {rows.length === 0 ? <EmptyState title="Không có hoạt động" /> : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-2/60 text-left text-muted-foreground">
                <tr>{["Thời điểm", "Người thực hiện", "Hành động", "Chi tiết"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y">
                {rows.map(({ a, actor }) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap px-3 py-1.5 text-muted-foreground">{formatDateTime(a.createdAt)}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">{actor ?? "Hệ thống"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 font-mono">{a.action}</td>
                    <td className="px-3 py-1.5">
                      {a.entityType === "content" && a.entityId ? <Link className="hover:text-primary hover:underline" href={`/studio/${a.entityId}`}>{a.summary}</Link> : a.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    );
  }

  async function DataTab({ isAdmin }: { isAdmin: boolean }) {
    const [flag] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "private_seed_loaded")).limit(1);
    const loaded = flag?.value as { at?: string; source?: string } | undefined;
    return (
      <div className="grid max-w-4xl gap-4 md:grid-cols-2">
        {isAdmin ? (
          <Card className="md:col-span-2">
            <CardHeader title="Nạp dữ liệu workspace (một lần)" description="Dùng khi khởi tạo hệ thống mới: nạp pillar, angle, Brand Knowledge, giá cước (ở trạng thái Chờ xác nhận), lịch nội dung từ file workspace .json." />
            <CardBody>
              {loaded ? (
                <p className="text-xs text-muted-foreground">Đã nạp lúc {formatDateTime(loaded.at)}{loaded.source ? ` · Nguồn: ${loaded.source}` : ""}.</p>
              ) : (
                <WorkspaceImportForm />
              )}
            </CardBody>
          </Card>
        ) : null}
        <Card>
          <CardHeader title="Xuất nội dung" description="CSV hoặc Excel, có thể mở lại bằng Google Sheets." />
          <CardBody className="flex gap-2">
            <Button asChild size="sm" variant="outline"><a href="/api/export/content?format=csv">Tải CSV</a></Button>
            <Button asChild size="sm" variant="outline"><a href="/api/export/content?format=xlsx">Tải Excel</a></Button>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Backup toàn bộ workspace" description="File JSON gồm mọi bảng dữ liệu (không gồm mật khẩu). Lưu ở nơi an toàn — file chứa dữ liệu nội bộ." />
          <CardBody>
            {isAdmin ? <Button asChild size="sm"><a href="/api/export/backup">Tải backup JSON</a></Button> : <p className="text-xs text-muted-foreground">Chỉ Admin được tải backup toàn bộ.</p>}
          </CardBody>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader title="Chiến lược backup đề xuất" />
          <CardBody className="space-y-1.5 text-xs text-muted-foreground">
            <p>1. Supabase: bật Point-in-Time Recovery hoặc daily backup của gói đang dùng; kiểm tra khôi phục mỗi quý.</p>
            <p>2. Hằng tuần: Admin tải backup JSON và lưu vào Drive nội bộ có giới hạn quyền truy cập.</p>
            <p>3. Trước mỗi lần migration: chạy <code className="font-mono">pg_dump</code> và lưu kèm phiên bản migration.</p>
            <p>Chi tiết xem docs/ARCHITECTURE.md.</p>
          </CardBody>
        </Card>
      </div>
    );
  }
}
