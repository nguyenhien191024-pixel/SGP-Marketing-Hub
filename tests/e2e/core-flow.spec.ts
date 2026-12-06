import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "E2e-Admin-Passw0rd";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login")), page.locator("button[type=submit]").click()]);
}

test("unauthenticated users are redirected to login", async ({ page }) => {
  await page.goto("/calendar");
  await expect(page).toHaveURL(/\/login/);
});

test("content → approval → schedule workflow with server-side guards", async ({ browser }) => {
  const title = `E2E Gửi hàng đi Úc ${Date.now()}`;

  // 1. Creator (admin) creates content and writes a caption
  const admin = await browser.newPage();
  await login(admin, "admin@sgp.local");
  await admin.goto("/calendar?view=table");
  await admin.getByRole("button", { name: "Tạo nội dung" }).first().click();
  await admin.locator("#title").fill(title);
  await admin.locator("#publishDate").fill("2027-01-15");
  await admin.getByRole("button", { name: "Tạo & mở Studio" }).click();
  await admin.waitForURL(/\/studio\//);
  await admin.locator("#caption").fill("Gửi hàng đi Úc: kiểm tra danh mục hàng trước khi đóng gói. Inbox để được tư vấn.");
  await expect(admin.getByText(/Đã lưu \d/)).toBeVisible();

  // 2. Scheduling before approval is blocked (UI disables it; server re-checks via checkMove)
  await expect(admin.getByLabel("Trạng thái").locator('option[value="scheduled"]')).toBeDisabled();

  // 3. Request approval
  await admin.getByRole("button", { name: "Gửi duyệt" }).first().click();
  await admin.locator("#message").fill("Nhờ check thông tin hàng cấm đi Úc.");
  await admin.getByRole("dialog").getByRole("button", { name: "Gửi duyệt" }).click();
  await expect(admin.getByText("Chờ duyệt").first()).toBeVisible();
  const studioUrl = admin.url();

  // 4. Reviewer approves in Approval Center
  const ctx = await browser.newContext();
  const reviewer = await ctx.newPage();
  await login(reviewer, "reviewer@sgp.local");
  const contentId = studioUrl.split("/studio/")[1];
  await reviewer.goto(`/approvals?focus=${contentId}`);
  await expect(reviewer.getByRole("button", { name: new RegExp(title) })).toHaveAttribute("aria-expanded", "true");
  await reviewer.getByRole("button", { name: "Phê duyệt" }).click();
  await expect(reviewer.getByText("Không có nội dung chờ duyệt")).toBeVisible();

  // Reviewer has no create rights (UI hidden + server enforced)
  await reviewer.goto("/calendar");
  await expect(reviewer.getByRole("button", { name: "Tạo nội dung" })).toHaveCount(0);

  // 5. Now the creator can schedule
  await admin.goto(studioUrl);
  await expect(admin.getByText("Đã duyệt").first()).toBeVisible();
  await admin.getByLabel("Trạng thái").selectOption("scheduled");
  await expect(admin.getByLabel("Trạng thái")).toHaveValue("scheduled");

  // 6. Editing approved copy invalidates the approval
  await admin.locator("#caption").fill("Nội dung đã sửa sau khi duyệt.");
  await expect(admin.getByText(/cần gửi duyệt lại/i).first()).toBeVisible();
  await admin.reload();
  await expect(admin.getByLabel("Trạng thái")).toHaveValue("revision");
  await ctx.close();
});

test("viewer is read-only across modules", async ({ page }) => {
  await login(page, "viewer@sgp.local");
  await page.goto("/ideas");
  await expect(page.getByRole("button", { name: "Thêm ý tưởng" })).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Thêm thành viên" })).toHaveCount(0);
  const res = await page.request.get("/api/export/backup");
  expect(res.status()).toBe(403);
});

test("admin can manage ideas and convert one into content", async ({ page }) => {
  await login(page, "admin@sgp.local");
  await page.goto("/ideas");
  await page.getByRole("button", { name: "Thêm ý tưởng" }).first().click();
  const idea = `Ý tưởng E2E ${Date.now()}`;
  await page.locator("#f-title").fill(idea);
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByRole("heading", { name: idea })).toBeVisible();
  const card = page.locator("div.rounded-lg", { has: page.getByRole("heading", { name: idea }) });
  await card.getByRole("button", { name: "Chuyển thành nội dung" }).click();
  await page.getByRole("button", { name: "Tạo & mở Studio" }).click();
  await page.waitForURL(/\/studio\//);
  await expect(page.getByLabel("Tiêu đề nội dung")).toHaveValue(idea);
});

test("count tabs filter content and saved views persist per user", async ({ page }) => {
  await login(page, "admin@sgp.local");
  await page.goto("/calendar?view=table");
  const tabs = page.getByRole("navigation", { name: "Lọc nhanh" });
  await tabs.getByRole("link", { name: /Chưa gắn pillar/ }).click();
  await expect(page).toHaveURL(/tab=nopillar/);
  await page.getByRole("button", { name: "Lưu bộ lọc" }).click();
  await page.locator("#view-name").fill("Chưa gắn pillar");
  await page.locator("form").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByRole("button", { name: "Xoá bộ lọc Chưa gắn pillar" })).toBeVisible();
  // Another user does not see it
  const other = await page.context().browser()!.newContext();
  const p2 = await other.newPage();
  await login(p2, "content.creator@sgp.local");
  await p2.goto("/calendar?view=table");
  await expect(p2.getByRole("button", { name: "Xoá bộ lọc Chưa gắn pillar" })).toHaveCount(0);
  await other.close();
  // Owner deletes it
  await page.getByRole("button", { name: "Xoá bộ lọc Chưa gắn pillar" }).click();
  await expect(page.getByRole("button", { name: "Xoá bộ lọc Chưa gắn pillar" })).toHaveCount(0);
});

test("campaign brief and sourced channel metrics (no fake numbers)", async ({ page }) => {
  await login(page, "admin@sgp.local");
  await page.goto("/campaigns");
  await page.getByRole("button", { name: "Tạo campaign" }).first().click();
  const name = `Campaign E2E ${Date.now()}`;
  await page.locator("#f-name").fill(name);
  await page.locator("#f-startDate").fill("2027-01-01");
  await page.locator("#f-endDate").fill("2027-01-31");
  await page.locator("#f-objective").fill("Tăng yêu cầu báo giá tuyến Mỹ [cần xác minh]");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await page.waitForURL(/\/campaigns\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Chưa có số liệu.")).toBeVisible();

  // Analytics: channel metric requires a source
  await page.goto("/analytics?month=2026-12");
  await expect(page.getByRole("heading", { name: "Social Analytics" })).toBeVisible();
  await page.getByRole("button", { name: "Nhập số liệu kênh" }).first().click();
  await page.locator("#f-periodStart").fill("2026-12-01");
  await page.locator("#f-periodEnd").fill("2026-12-05");
  await page.locator("#f-value").fill("1234");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByRole("dialog")).toBeVisible(); // blocked: no source
  await page.locator("#f-source").fill("Meta Business Suite → Insights");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("1.234").first()).toBeVisible();

  // Viewer cannot enter metrics
  const other = await page.context().browser()!.newContext();
  const v = await other.newPage();
  await login(v, "viewer@sgp.local");
  await v.goto("/analytics");
  await expect(v.getByRole("button", { name: "Nhập số liệu kênh" })).toHaveCount(0);
  await v.goto("/campaigns");
  await expect(v.getByRole("button", { name: "Tạo campaign" })).toHaveCount(0);
  await other.close();
});

test("facebook connector: cron endpoint is protected and the page shows the connection state", async ({ page, request }) => {
  expect((await request.get("/api/cron/meta-sync")).status()).toBe(401);
  expect((await request.get("/api/cron/meta-sync", { headers: { authorization: "Bearer wrong-secret-wrong-secret-12" } })).status()).toBe(401);
  const okRes = await request.get("/api/cron/meta-sync", { headers: { authorization: "Bearer e2e-cron-secret-0123456789abcdef" } });
  expect(await okRes.json()).toEqual({ ok: false, error: "meta_not_configured" });

  await login(page, "admin@sgp.local");
  await page.goto("/analytics");
  await expect(page.getByRole("heading", { name: "Kết nối Facebook Page" })).toBeVisible();
  await expect(page.getByText("Chưa kết nối", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Đồng bộ ngay" })).toHaveCount(0);
});
