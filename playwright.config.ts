import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against an isolated embedded database (.data/e2e-pglite) that is wiped before each run,
 * so it never touches real workspace data. Private seed data is skipped.
 */
const PORT = Number(process.env.E2E_PORT ?? 3200);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", locale: "vi-VN", timezoneId: "Asia/Ho_Chi_Minh" },
  projects: [{ name: "chromium", use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        // Optional: point at a preinstalled Chromium instead of running `playwright install`.
        launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
      } }],
  webServer: {
    command: `rm -rf .data/e2e-pglite && npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      PGLITE_DIR: ".data/e2e-pglite",
      SEED_ADMIN_PASSWORD: "E2e-Admin-Passw0rd",
      SKIP_PRIVATE_SEED: "true",
      CRON_SECRET: "e2e-cron-secret-0123456789abcdef",
    },
  },
});
