import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayOfEndTime, describeGraphError, linkClicksOf, postKeys, sumDaily, syncWindow, urlKeys } from "@/lib/meta";

describe("meta helpers", () => {
  it("maps Meta end_time to the measured day", () => {
    expect(dayOfEndTime("2026-12-02T08:00:00+0000")).toBe("2026-12-01");
    expect(dayOfEndTime("garbage")).toBeNull();
  });

  it("sums only days inside the window and reports missing data as null", () => {
    const values = [
      { value: 10, end_time: "2026-12-01T08:00:00+0000" }, // 30/11 — outside
      { value: 5, end_time: "2026-12-02T08:00:00+0000" },
      { value: 7, end_time: "2026-12-03T08:00:00+0000" },
      { value: "x", end_time: "2026-12-04T08:00:00+0000" },
    ];
    expect(sumDaily(values, "2026-12-01", "2026-12-05")).toEqual({ value: 12, days: 2 });
    expect(sumDaily([], "2026-12-01", "2026-12-05")).toBeNull();
  });

  it("uses month-to-date up to yesterday, closing the previous month on the 1st", () => {
    expect(syncWindow("2026-12-07")).toEqual({ from: "2026-12-01", to: "2026-12-06" });
    expect(syncWindow("2027-01-01")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("matches posts by permalink, numeric post id or pfbid", () => {
    const hub = new Set([
      ...urlKeys("https://www.facebook.com/sgp/posts/pfbid0AbC123?ref=share"),
      ...urlKeys("https://m.facebook.com/story.php?story_fbid=1234567890123&id=111"),
    ]);
    const hit = (p: { id: string; permalink_url?: string }) => postKeys(p).some((k) => hub.has(k));
    expect(hit({ id: "111_999", permalink_url: "https://www.facebook.com/sgp/posts/pfbid0abc123" })).toBe(true);
    expect(hit({ id: "111_1234567890123", permalink_url: "https://www.facebook.com/111/posts/pfbidZZZ" })).toBe(true);
    expect(hit({ id: "111_5555555555", permalink_url: "https://www.facebook.com/sgp/posts/pfbidOTHER" })).toBe(false);
  });

  it("reads link clicks and never echoes a token in errors", () => {
    expect(linkClicksOf([{ value: { "link clicks": 4, "other clicks": 9 } }])).toBe(4);
    expect(linkClicksOf([{ value: { "other clicks": 9 } }])).toBe(0);
    expect(describeGraphError(400, { error: { code: 190, message: "expired" } })).toMatch(/hết hạn/);
    expect(describeGraphError(500, { error: { message: "bad access_token=SECRET123 here" } })).not.toContain("SECRET123");
  });
});

/* ---------------- runMetaSync against a fake Graph API and a fake DB ---------------- */

vi.mock("server-only", () => ({}));
const logged: { action: string; summary?: string }[] = [];
vi.mock("@/lib/activity", () => ({ logActivity: async (_db: unknown, e: { action: string; summary?: string }) => void logged.push(e) }));

const inserted: { table: string; rows: Record<string, unknown>[] }[] = [];
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/db/schema");
  const tableName = (t: unknown) => (t === schema.channelMetrics ? "channel" : t === schema.contentMetrics ? "content" : "other");
  const tx = {
    delete: () => ({ where: async () => undefined }),
    insert: (t: unknown) => ({ values: async (v: Record<string, unknown> | Record<string, unknown>[]) => void inserted.push({ table: tableName(t), rows: Array.isArray(v) ? v : [v] }) }),
  };
  const db = {
    select: () => ({
      from: async (t: unknown) =>
        t === schema.contentItems
          ? [{ id: "c-1", url: "https://www.facebook.com/sgp/posts/pfbidMATCH" }, { id: "c-2", url: null }]
          : [{ id: "c-3", url: "https://www.facebook.com/sgp/videos/7777777777", platform: "facebook" }],
    }),
    transaction: async (fn: (t: typeof tx) => Promise<void>) => fn(tx),
  };
  return { getDb: async () => db, schema };
});

type Handler = (path: string, q: URLSearchParams) => { status?: number; body: unknown };
function fakeGraph(handler: Handler) {
  return vi.fn(async (input: URL | string) => {
    const url = new URL(String(input));
    expect(url.hostname).toBe("graph.facebook.com");
    const path = url.pathname.replace(/^\/v\d+\.\d+\//, "");
    const { status = 200, body } = handler(path, url.searchParams);
    return new Response(JSON.stringify(body), { status });
  });
}

const day = (d: string, value: unknown) => ({ value, end_time: `${d}T08:00:00+0000` });

describe("runMetaSync", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T03:00:00Z")); // 10:00 VN
    inserted.length = 0;
    logged.length = 0;
    vi.stubEnv("META_PAGE_TOKEN", "test-token");
    vi.stubEnv("META_PAGE_ID", "");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("falls back across metric names, stores sourced month-to-date values and matches posts", async () => {
    const fetchMock = fakeGraph((path, q) => {
      if (path === "me") return { body: { id: "111", name: "SGP Page", followers_count: 4200 } };
      if (path === "111/insights") {
        const m = q.get("metric");
        if (m === "page_media_view") return { status: 400, body: { error: { code: 100, message: "invalid metric" } } };
        if (m === "page_impressions") return { body: { data: [{ name: m, values: [day("2026-12-02", 100), day("2026-12-03", 50)] }] } };
        if (m === "page_post_engagements") return { body: { data: [{ name: m, values: [day("2026-12-02", 9)] }] } };
        return { status: 400, body: { error: { code: 100, message: "invalid metric" } } };
      }
      if (path === "111/posts")
        return {
          body: {
            data: [
              { id: "111_1", permalink_url: "https://www.facebook.com/sgp/posts/pfbidMATCH", created_time: "2026-12-03T02:00:00+0000", reactions: { summary: { total_count: 20 } }, comments: { summary: { total_count: 3 } }, shares: { count: 2 } },
              { id: "111_7777777777", permalink_url: "https://www.facebook.com/sgp/videos/7777777777", created_time: "2026-12-04T02:00:00+0000", reactions: { summary: { total_count: 1 } }, comments: { summary: { total_count: 0 } } },
              { id: "111_3", permalink_url: "https://www.facebook.com/sgp/posts/pfbidNOPE", created_time: "2026-12-05T02:00:00+0000" },
            ],
          },
        };
      if (path.endsWith("/insights")) {
        const names = (q.get("metric") ?? "").split(",");
        if (names.length === 1 && names[0] !== "post_media_view" && names[0] !== "post_clicks_by_type") return { status: 400, body: { error: { code: 100, message: "invalid" } } };
        return {
          body: {
            data: names.map((n) => ({ name: n, values: [{ value: n === "post_clicks_by_type" ? { "link clicks": 5 } : 300 }] })),
          },
        };
      }
      return { status: 404, body: { error: { message: "unknown" } } };
    });
    vi.stubGlobal("fetch", fetchMock);
    const { runMetaSync } = await import("@/server/meta-sync");
    const r = await runMetaSync({ actorId: null, trigger: "cron" });

    expect(r.ok).toBe(true);
    expect(r.window).toEqual({ from: "2026-12-01", to: "2026-12-06" });
    expect(r.channel).toEqual([
      { metric: "followers", value: 4200, via: "followers_count" },
      { metric: "views", value: 150, via: "page_impressions" },
      { metric: "engagement", value: 9, via: "page_post_engagements" },
    ]);
    expect(r.unavailable).toEqual(["new_followers", "reach"]);
    expect(r.posts).toEqual({ scanned: 3, matched: 2, stored: 2 });
    expect(r.unmatched.map((u) => u.permalink)).toEqual(["https://www.facebook.com/sgp/posts/pfbidNOPE"]);

    const channelRows = inserted.filter((i) => i.table === "channel").flatMap((i) => i.rows);
    expect(channelRows.every((row) => row.source === "Meta Graph API (tự động)" && row.periodStart === "2026-12-01" && row.periodEnd === "2026-12-06")).toBe(true);
    const contentRows = inserted.filter((i) => i.table === "content").flatMap((i) => i.rows);
    const c1 = contentRows.find((row) => row.contentId === "c-1")!;
    expect(c1).toMatchObject({ platform: "facebook", capturedAt: "2026-12-07", views: 300, linkClicks: 5, reactions: 20, comments: 3, shares: 2, engagement: 25 });
    expect(contentRows.find((row) => row.contentId === "c-3")).toBeTruthy();

    // Read-only: every request was a GET and the token never left graph.facebook.com
    for (const [, init] of fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]) expect(init?.method ?? "GET").toBe("GET");
    expect(logged.at(-1)?.action).toBe("meta.sync");
  });

  it("reports an expired token without storing anything", async () => {
    vi.stubGlobal("fetch", fakeGraph(() => ({ status: 400, body: { error: { code: 190, message: "Session has expired" } } })));
    const { runMetaSync } = await import("@/server/meta-sync");
    const r = await runMetaSync({ actorId: null, trigger: "manual" });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/hết hạn/);
    expect(inserted).toHaveLength(0);
    expect(logged.at(-1)?.action).toBe("meta.sync_failed");
  });
});
