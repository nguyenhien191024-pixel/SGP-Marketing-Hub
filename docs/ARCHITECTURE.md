# Kiến trúc — SGP Marketing Hub

## Stack

| Lớp | Công nghệ |
|---|---|
| Web | Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript |
| UI | Tailwind CSS v4, component tự viết theo phong cách shadcn (Radix primitives), lucide-react, sonner, next-themes, cmdk, @dnd-kit |
| Dữ liệu | PostgreSQL qua Drizzle ORM. Production: Supabase Postgres. Dev/test: PGlite (Postgres WASM nhúng) |
| Validation | zod 4 — mọi input của server action đều được parse ở server |
| Auth | Email + mật khẩu (scrypt), session JWT HS256 (jose) trong cookie httpOnly |
| Test | Vitest (unit), Playwright (e2e) |

Múi giờ mặc định: `Asia/Ho_Chi_Minh` (`src/lib/dates.ts` tính "hôm nay" theo giờ Việt Nam, không phụ thuộc giờ server).

## Cấu trúc thư mục

```
src/
  app/
    (app)/            # mọi trang cần đăng nhập (layout gọi requireUser)
    login/            # trang đăng nhập
    api/export/       # xuất CSV/XLSX, backup JSON (kiểm tra quyền)
    api/health/       # health check
  components/ui/      # design system
  components/layout/  # sidebar, topbar, command search
  components/shared/  # filter bar, entity form, diff view, content badges…
  lib/
    db/               # schema, kết nối, seed hệ thống, seed private
    auth/             # password, session, DAL (getCurrentUser / requirePermission)
    rbac.ts           # vai trò × quyền (pure)
    workflow.ts       # luật workflow & duyệt (pure)
    validation.ts     # zod schemas
    import-map.ts     # ánh xạ cột CSV/XLSX/Google Sheet (pure)
  server/             # server actions theo module
  proxy.ts            # chuyển hướng lạc quan về /login khi không có cookie
drizzle/              # migration SQL
supabase/rls.sql      # bật RLS cho Supabase
tests/unit, tests/e2e
```

## Data layer

- `getDb()` (`src/lib/db/index.ts`) là singleton: có `DATABASE_URL` → postgres-js; không có → PGlite tại `.data/pglite` (hoặc `PGLITE_DIR`). Production bắt buộc `DATABASE_URL` trừ khi `ALLOW_EMBEDDED_DB=true`.
- Migration: `drizzle-kit generate` sinh SQL vào `drizzle/`. PGlite luôn tự migrate; Postgres migrate bằng `npm run db:migrate` hoặc `DB_AUTO_MIGRATE=true`.
- Sau migration, `ensureSystemData()` tạo dữ liệu hệ thống idempotent, sau đó `loadPrivateSeed()` nạp `seed/private/workspace.json` đúng một lần (đánh dấu bằng `app_settings.private_seed_loaded`).

### Mô hình chính

`objectives → pillars → angles`, `campaigns`, `ideas → content_items` (mã `SGP-0001` từ `seq`), `content_revisions` (snapshot mỗi lần gửi duyệt/lưu phiên bản), `approval_requests` (gắn `revision`), `content_versions` (bản theo nền tảng), `checklist_items`, `comments`, `attachments` (link), `content_metrics` / `channel_metrics` (bắt buộc có `source`), `kpi_targets`, `brand_entries` + `brand_entry_versions`, `price_entries`, `workflow_statuses`, `platforms`, `markets`, `services`, `notifications`, `activity_log`.

## Bảo mật

- **Authentication**: `src/lib/auth`. Mật khẩu scrypt + salt; khoá tạm 5 phút sau 5 lần sai (bộ đếm trong bộ nhớ theo từng instance — khi chạy nhiều instance nên chuyển sang Redis/DB). Cookie `sgp_session` httpOnly, SameSite=Lax, Secure ở production, hết hạn 12 giờ. `SESSION_SECRET` bắt buộc ở production.
- **Authorization**: 8 vai trò × 18 quyền (`src/lib/rbac.ts`). Mọi server action gọi `requirePermission()`; trang gọi `requireUser()` / `requirePagePermission()`. `proxy.ts` chỉ là lớp chuyển hướng lạc quan, không phải lớp bảo vệ.
- **Workflow guard** (`src/lib/workflow.ts`, kiểm tra ở server):
  - Không chuyển trực tiếp sang *Approved* — chỉ qua quyết định trong Approval Center.
  - *Scheduled / Published / Tracking* yêu cầu `approval_status = approved`.
  - Quyết định duyệt chỉ hợp lệ khi `content.current_revision = request.revision` (duyệt đúng bản đã gửi).
  - Sửa trường nhạy cảm (title, hook, caption, script, CTA, hashtag, brief) sau khi duyệt → huỷ duyệt, chuyển về *Revision*.
  - Trạng thái tuỳ chỉnh không thể bỏ qua bước duyệt.
- **Brand Knowledge**: chỉ vai trò có `brand.verify` mới đánh dấu *Đã xác nhận*; người khác sửa nội dung đã xác nhận → tự về *Chờ xác nhận*. Giá nhập từ seed luôn ở trạng thái *Chờ xác nhận*.
- **Input validation**: zod ở server; link chỉ chấp nhận http(s); file import ≤ 5 MB, ≤ 2.000 dòng; ô xuất CSV/XLSX được chặn formula injection.
- **Headers**: X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy; tắt `x-powered-by`.
- **Activity log**: mọi thao tác ghi `activity_log` (ai, làm gì, lúc nào).
- **RLS (Supabase)**: `supabase/rls.sql` bật RLS trên mọi bảng, không tạo policy cho `anon`/`authenticated` và thu hồi quyền — Data API không đọc được dữ liệu. App truy cập DB chỉ từ server.
- **Secrets**: chỉ qua biến môi trường. `.env*` (trừ `.env.example`), `.data/`, `seed/private/` đều được gitignore.
- **Dữ liệu cá nhân**: MVP không lưu thông tin liên hệ khách hàng. Module Leads (Phase 2) cần chính sách xử lý dữ liệu trước khi xây.

## Backup strategy

1. **Supabase**: bật daily backup / Point-in-Time Recovery theo gói; thử khôi phục mỗi quý.
2. **Ứng dụng**: Admin tải *Settings → Dữ liệu & Backup → Tải backup JSON* (`/api/export/backup`, mọi bảng, không gồm password hash) hằng tuần, lưu ở Drive nội bộ giới hạn quyền.
3. **Trước migration**: `pg_dump "$DATABASE_URL" > backup-YYYYMMDD.sql`.
4. **Dev**: PGlite nằm trong `.data/` — sao chép thư mục khi cần.

## Mở rộng nền tảng

Nền tảng là dữ liệu (`platforms`), không phải enum trong code: thêm Instagram/YouTube/Zalo/LinkedIn trong Settings, Calendar/Studio/filter tự nhận. Workflow status, thị trường, dịch vụ, pillar, angle cũng là dữ liệu.

## Lộ trình Phase 2 (đề xuất)

1. **Supabase Auth adapter** (`AUTH_PROVIDER=supabase`) — giữ nguyên DAL và RBAC.
2. **Media Library** — Supabase Storage bucket private + signed URL.
3. **Social Analytics** — đọc Facebook Page Insights / TikTok Business API (chỉ đọc), ghi vào `content_metrics` / `channel_metrics` kèm nguồn.
4. **Social Publishing** — chỉ nội dung *Approved*, luôn có bước xác nhận thủ công cuối cùng.
5. **Campaigns, Leads** (có kiểm soát dữ liệu cá nhân), **Market Research, Competitor, Customer Insight**.
6. **AI Assistant** — chỉ khi được duyệt chi phí; chỉ dùng Brand Knowledge *Đã xác nhận*.
