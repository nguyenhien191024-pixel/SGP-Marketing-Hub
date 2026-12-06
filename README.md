# SGP Marketing Hub

Hệ thống quản lý Social Media & Marketing nội bộ cho **SGP Logistics – Saigon Pacific**: từ Brand Knowledge, Content Strategy, Idea Library, Content Calendar, Content Studio, Production Kanban đến Approval Workflow.

> Repo này chỉ chứa mã nguồn. Dữ liệu kinh doanh (giá cước, chiến lược, số liệu kênh) **không** được commit — xem mục [Dữ liệu](#dữ-liệu).

## Phase 1 — đã có

| Module | Đường dẫn | Nội dung chính |
|---|---|---|
| Dashboard | `/` | Tổng quan tháng, việc của tôi, lịch 14 ngày, tỷ trọng pillar kế hoạch vs thực tế, nội dung quá hạn, KPI (chỉ số liệu thật có nguồn) |
| Brand Knowledge | `/brand` | 12 mục thương hiệu + bảng giá cước + dịch vụ; trạng thái xác minh, nguồn, lịch sử phiên bản, so sánh & khôi phục |
| Content Strategy | `/strategy` | Objective → Pillar → Angle, tỷ trọng kế hoạch vs thực tế, Customer Insight (giả thuyết / đã kiểm chứng) |
| Idea Library | `/ideas` | Kho ý tưởng gắn pillar/angle, shortlist, chuyển thành nội dung |
| Content Calendar | `/calendar` | Month / Week / Table / Timeline, kéo thả đổi ngày, lọc, bulk action, nội dung lặp lại, nhập CSV/XLSX, xuất CSV/XLSX |
| Content Studio | `/studio/[id]` | Caption + công thức (AIDA, PAS, BAB, FAB, Storytelling, 4U), bảng script video, brief, đa nền tảng, checklist, thảo luận, phiên bản & diff, autosave, cảnh báo claim |
| Production | `/production` | Kanban theo workflow, kéo thả, chặn chuyển trạng thái cần duyệt |
| Approval Center | `/approvals` | Hàng chờ duyệt, so sánh phiên bản, phê duyệt / yêu cầu sửa / từ chối, lịch sử |
| Settings | `/settings` | Team & phân quyền, workflow tuỳ chỉnh, nền tảng, thị trường, màu thương hiệu, claim rules, tích hợp, Activity Log, backup |

Các module Phase 2 (Market Research, Competitor, Customer Insight, Media Library, Social Publishing, Analytics, Campaigns, Leads, AI Assistant) hiển thị trang mô tả phạm vi tại `/modules/<slug>`, chưa hoạt động.

## Chạy local

Yêu cầu: Node.js 20+.

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Mở http://localhost:3000. Không cần cài database: khi `DATABASE_URL` để trống, app dùng PGlite (Postgres nhúng) lưu ở `./.data/pglite`, tự chạy migration và tạo dữ liệu hệ thống.

**Tài khoản lần đầu:** nếu `SEED_ADMIN_PASSWORD` trống, mật khẩu admin được sinh ngẫu nhiên và ghi vào `./.data/dev-credentials.txt`. Ở môi trường dev, mỗi vai trò có một tài khoản demo (`reviewer@sgp.local`, `content.creator@sgp.local`, …) dùng chung mật khẩu đó.

## Lệnh

| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Build & chạy production |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Unit test (Vitest) |
| `npm run test:e2e` | E2E (Playwright) trên database tạm `./.data/e2e-pglite` — không đụng dữ liệu thật. Lần đầu: `npx playwright install chromium` hoặc đặt `PW_CHROMIUM_PATH` |
| `npm run db:generate` | Sinh migration từ `src/lib/db/schema.ts` |
| `npm run db:migrate` | Chạy migration lên `DATABASE_URL` |

## Dữ liệu

- **Dữ liệu hệ thống** (vai trò, workflow, nền tảng, 9 thị trường, 9 dịch vụ): tạo tự động khi khởi động.
- **Dữ liệu kinh doanh**: đặt file `seed/private/workspace.json` (đã gitignore) — được nạp **một lần** vào database trống. Định dạng: type `PrivateSeed` trong `src/lib/db/seed/private.ts`.
- **Google Sheets**: hệ thống không ghi vào Sheet gốc. Xuất Sheet ra CSV/XLSX → Content Calendar → *Nhập*. Hỗ trợ cả cột của sheet CONTENT CALENDAR (NGÀY, DẠNG, PILLAR, ANGLE, TITLE, ON AIR, LINK AIR, TRẠNG THÁI…).
- Giá cước, thời gian vận chuyển, chính sách **không hard-code** — tất cả quản lý trong Brand Knowledge, có trạng thái xác minh.

## Triển khai production

Hướng dẫn từng bước (Supabase + Vercel, không cần cài gì): [docs/DEPLOY.md](docs/DEPLOY.md).

Tóm tắt: `DATABASE_URL` (Supabase Session pooler), `DB_AUTO_MIGRATE=true`, `SESSION_SECRET` (≥ 32 ký tự), `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (≥ 10 ký tự). Lần chạy đầu tự tạo bảng, bật Row Level Security (migration `0001_enable_rls`) và tạo Admin. Dữ liệu kinh doanh nạp một lần qua Settings → Dữ liệu & Backup.

Kết nối Facebook Page để tự lấy số liệu hằng ngày (chỉ đọc): [docs/META-CONNECT.md](docs/META-CONNECT.md).

Chi tiết kiến trúc, bảo mật và backup: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Nguyên tắc an toàn

- Không commit `.env*`, `.data/`, `seed/private/`. Không hard-code API key.
- Nội dung chưa được phê duyệt không thể chuyển sang Scheduled/Published (chặn ở server).
- Không tự động đăng bài, không gọi API trả phí trong MVP.
- Dashboard chỉ hiển thị số liệu có nguồn; không tạo số liệu mẫu.
