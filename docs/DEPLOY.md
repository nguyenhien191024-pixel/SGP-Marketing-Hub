# Đưa SGP Marketing Hub lên mạng (Supabase + Vercel)

Thời gian: khoảng 20 phút. Không cần cài gì trên máy. Mọi mật khẩu chỉ nhập vào Supabase/Vercel — **không gửi qua chat, email hay Zalo**.

## 0. Chuẩn bị

- Repo GitHub `SGP-Marketing-Hub` nên ở chế độ **Private**: GitHub → repo → Settings → General → Danger Zone → Change visibility → Private.
- Code cần nằm trên nhánh `main` (Vercel dùng nhánh này cho bản production).

## 1. Supabase — tạo database

1. https://supabase.com/dashboard → **New project**.
2. Name: `sgp-marketing-hub` · Region: **Southeast Asia (Singapore)** · Database Password: bấm *Generate*, lưu vào trình quản lý mật khẩu.
3. Đợi project tạo xong (1–2 phút) → bấm **Connect** (trên cùng) → mục **Session pooler** → copy chuỗi dạng:
   `postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`
4. Thay `[YOUR-PASSWORD]` bằng mật khẩu ở bước 2. Đây là `DATABASE_URL`.

> Dùng **Session pooler (cổng 5432)**, không dùng Transaction pooler (6543). Không cần chạy SQL thủ công: bảng và Row Level Security được tạo tự động ở lần chạy đầu.

## 2. Vercel — đưa web lên

1. https://vercel.com/new → **Import Git Repository** → chọn `SGP-Marketing-Hub` (cấp quyền GitHub cho Vercel nếu được hỏi).
2. Framework: Next.js (tự nhận). Không đổi Build Command.
3. Mở **Environment Variables**, thêm:

| Name | Value |
|---|---|
| `DATABASE_URL` | chuỗi ở bước 1.4 |
| `DB_AUTO_MIGRATE` | `true` |
| `SESSION_SECRET` | chuỗi ngẫu nhiên **≥ 32 ký tự** (tạo bằng trình quản lý mật khẩu, 48 ký tự, không dấu) |
| `SEED_ADMIN_EMAIL` | email đăng nhập của Admin |
| `SEED_ADMIN_PASSWORD` | mật khẩu Admin, **≥ 10 ký tự** |

4. Bấm **Deploy**. Sau 2–3 phút Vercel cho link dạng `https://sgp-marketing-hub-xxx.vercel.app`.

## 3. Lần đăng nhập đầu tiên

1. Mở link → đăng nhập bằng `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
   - Kiểm tra nhanh: `https://<link>/api/health` trả `{"ok":true,"db":"postgres"}`.
2. **Settings → Dữ liệu & Backup → Nạp dữ liệu workspace**: chọn file `workspace.json` → *Nạp dữ liệu*. Chỉ nạp được một lần.
3. **Settings → Team & phân quyền → Thêm thành viên**: tạo tài khoản cho từng người với đúng vai trò.
4. **Brand Knowledge → Bảng giá cước**: Sales/Manager xác nhận từng dòng giá (đang ở *Chờ xác nhận*).
5. **Settings → Giao diện thương hiệu**: nhập mã màu đúng theo logo, tick *Đã đối chiếu*.
6. (Khuyến nghị) Vercel → Project → Settings → Environment Variables → xoá `SEED_ADMIN_PASSWORD` (chỉ dùng cho lần khởi tạo đầu).

## Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `/api/health` trả `ok:false` | Sai `DATABASE_URL` hoặc mật khẩu database. Kiểm tra lại, bấm *Redeploy* |
| Trang báo lỗi ngay khi mở | Thiếu `SESSION_SECRET` hoặc ngắn hơn 32 ký tự |
| Không đăng nhập được lần đầu | `SEED_ADMIN_PASSWORD` thiếu/ngắn hơn 10 ký tự; sửa rồi *Redeploy* (chỉ có hiệu lực khi chưa có user nào) |
| Supabase báo project *paused* | Gói Free tạm dừng sau thời gian không hoạt động — bấm *Restore* trong Supabase |

## Cập nhật phiên bản sau này

Mỗi lần code mới được đưa vào `main`, Vercel tự build và triển khai. Migration database chạy tự động (`DB_AUTO_MIGRATE=true`). Trước các thay đổi lớn: Settings → Dữ liệu & Backup → *Tải backup JSON*.
