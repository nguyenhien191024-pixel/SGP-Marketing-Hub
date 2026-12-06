# Kết nối Facebook Page (chỉ đọc số liệu)

Hub tự lấy số liệu Page và từng bài qua Meta Graph API, **1 lần/ngày** (Vercel Cron 00:00 UTC ≈ 7h sáng giờ VN; gói Hobby có thể lệch trong vòng 1 giờ). Có nút **Đồng bộ ngay** ở Social Analytics.

- Chỉ gửi request GET. Không đăng bài, không sửa Page, không chạm quảng cáo, không gửi dữ liệu của Hub sang Meta.
- Token chỉ nằm trong Environment Variables của Vercel. Không lưu vào database, không hiện trên giao diện, không gửi qua chat.
- Mọi số tự động có nguồn `Meta Graph API (tự động)`; số nhập tay giữ nguyên.

## Lấy gì

| Cấp | Chỉ số | Cách tính |
|---|---|---|
| Page | Views, Engagement, New followers | Tổng theo ngày, từ ngày 1 đến hôm qua (mỗi tháng 1 bản ghi, cập nhật hằng ngày) |
| Page | Reach | Tổng không trùng cho cả khoảng — nếu Meta không hỗ trợ thì bỏ qua, không cộng dồn theo ngày |
| Page | Followers | Số tại thời điểm lấy |
| Bài (đăng trong 35 ngày) | Views, Reach, Link clicks, Reactions, Comments, Shares | Lifetime, chụp 1 lần/ngày. Engagement = Reactions + Comments + Shares |

Tên chỉ số Insights của Meta thay đổi theo thời gian; Hub thử lần lượt các tên đã biết và báo "Meta không trả" nếu không có tên nào được chấp nhận. Ngày của Meta tính theo múi giờ của Meta [cần xác minh].

Bài trên Page chỉ được lưu khi khớp với một nội dung trong Hub qua **Published URL** (link bài, ID bài hoặc mã `pfbid`). Bài chưa khớp được liệt kê ở khung "Kết nối Facebook Page".

## Cài đặt (1 lần)

1. developers.facebook.com → My Apps → Create App → loại **Business**. Dùng tài khoản đang quản trị Page.
2. Meta Business Suite → Business settings → Users → **System users** → Add (vai trò Admin) → Assign assets → chọn Page SGP, quyền xem số liệu.
3. System user → **Generate new token** → chọn app ở bước 1 → tick `read_insights`, `pages_read_engagement`, `pages_show_list` → Token expiration: **Never**. Đây là *user* token của system user.
4. Đổi sang Page token: mở Graph API Explorer với token vừa tạo, gọi `me/accounts`, copy `access_token` của Page SGP.
5. Vercel → Project → Settings → Environment Variables (Production):
   - `META_PAGE_TOKEN` = Page token ở bước 4 (đánh dấu Sensitive)
   - `CRON_SECRET` = chuỗi ngẫu nhiên ≥ 32 ký tự
   - (tuỳ chọn) `META_PAGE_ID`, `META_GRAPH_VERSION`
6. Redeploy. Vào Social Analytics → Kết nối Facebook Page → **Đồng bộ ngay**.

App ở chế độ Development, chỉ đọc Page do chính bạn quản trị, thường không cần App Review [cần xác minh khi tạo app].

## Lỗi thường gặp

- *Token không hợp lệ hoặc đã hết hạn* (#190): tạo lại token (bước 3–4), cập nhật biến, redeploy.
- *Thiếu quyền* (#10/#200): token chưa có `read_insights` / `pages_read_engagement`, hoặc system user chưa được gán Page.
- *Giới hạn API* (#4/#17/#32/#613): tự thử lại ở lần đồng bộ sau.
