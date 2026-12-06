import { z } from "zod";
import { isValidISODate } from "./dates";

const optionalText = (max = 5000) =>
  z
    .string()
    .max(max, `Tối đa ${max} ký tự`)
    .transform((s) => s.trim())
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .optional();

const optionalDate = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => s === "" || isValidISODate(s), "Ngày không hợp lệ (YYYY-MM-DD)")
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .optional();

const optionalTime = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => s === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(s), "Giờ không hợp lệ (HH:mm)")
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .optional();

const optionalUrl = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => {
    if (s === "") return true;
    try {
      const u = new URL(s);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "Link phải bắt đầu bằng http:// hoặc https://")
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .optional();

const optionalUuid = z
  .string()
  .transform((s) => (s === "" ? null : s))
  .pipe(z.string().uuid("ID không hợp lệ").nullable())
  .nullable()
  .optional();

const keyList = z.array(z.string().max(40)).max(30).optional();

export const PRIORITY = z.enum(["urgent", "high", "medium", "low"]);

export const ScriptSceneSchema = z.object({
  id: z.string().max(64),
  scene: z.string().max(200),
  duration: z.string().max(40),
  voiceOver: z.string().max(4000),
  onScreenText: z.string().max(2000),
  visual: z.string().max(2000),
  footage: z.string().max(2000),
  motionGraphic: z.string().max(2000),
  editingEffect: z.string().max(1000),
  soundEffect: z.string().max(1000),
  reference: z.string().max(1000),
  notes: z.string().max(2000),
});

export const ContentInputSchema = z.object({
  title: z.string().trim().min(2, "Tiêu đề tối thiểu 2 ký tự").max(300),
  campaignId: optionalUuid,
  pillarId: optionalUuid,
  angleId: optionalUuid,
  topic: optionalText(500),
  insight: optionalText(2000),
  objective: optionalText(500),
  funnelStage: z.enum(["awareness", "consideration", "conversion", "retention", ""]).optional().transform((v) => v || null),
  markets: keyList,
  platforms: keyList,
  format: optionalText(40),
  contentType: z.string().max(40).optional(),
  hook: optionalText(1000),
  caption: optionalText(20000),
  formula: optionalText(40),
  script: z.array(ScriptSceneSchema).max(80).optional(),
  cta: optionalText(1000),
  hashtags: optionalText(1000),
  designBrief: optionalText(10000),
  motionBrief: optionalText(10000),
  referenceLink: optionalUrl,
  footageLink: optionalUrl,
  assigneeId: optionalUuid,
  designerId: optionalUuid,
  editorId: optionalUuid,
  startDate: optionalDate,
  deadline: optionalDate,
  publishDate: optionalDate,
  publishTime: optionalTime,
  priority: PRIORITY.optional(),
  feedback: optionalText(5000),
  publishedUrl: optionalUrl,
  performanceNote: optionalText(5000),
  notes: optionalText(5000),
  verificationNote: optionalText(2000),
});
export type ContentInput = z.infer<typeof ContentInputSchema>;

export const ContentCreateSchema = ContentInputSchema.extend({
  status: z.string().max(40).optional(),
  recurrence: z
    .object({
      every: z.enum(["none", "weekly", "biweekly", "monthly"]),
      count: z.coerce.number().int().min(1).max(52),
    })
    .optional(),
});

export const IdeaSchema = z.object({
  title: z.string().trim().min(2, "Tiêu đề tối thiểu 2 ký tự").max(300),
  hook: optionalText(1000),
  concept: optionalText(5000),
  trendingFormat: optionalText(200),
  referenceUrl: optionalUrl,
  insight: optionalText(2000),
  pillarId: optionalUuid,
  angleId: optionalUuid,
  markets: keyList,
  platforms: keyList,
  priority: PRIORITY,
  status: z.enum(["new", "shortlisted", "converted", "archived"]),
  tags: z.array(z.string().trim().max(40)).max(20),
  notes: optionalText(5000),
});

export const PillarSchema = z.object({
  code: z.string().trim().min(1, "Bắt buộc").max(10),
  name: z.string().trim().min(2, "Bắt buộc").max(120),
  objectiveId: optionalUuid,
  strategicObjective: optionalText(2000),
  targetAudience: optionalText(2000),
  customerInsight: optionalText(2000),
  keyMessage: optionalText(1000),
  touchpoint: optionalText(1000),
  desiredAction: optionalText(500),
  funnelStage: z.enum(["awareness", "consideration", "conversion", "retention", ""]).optional().transform((v) => v || null),
  kpi: optionalText(1000),
  targetShare: z.coerce.number().int().min(0).max(100),
  platforms: keyList,
  ownerId: optionalUuid,
  status: z.enum(["active", "paused", "archived"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Mã màu dạng #RRGGBB"),
});

export const AngleSchema = z.object({
  pillarId: z.string().uuid(),
  code: optionalText(20),
  name: z.string().trim().min(2, "Bắt buộc").max(200),
  touchpoint: optionalText(1000),
  suggestedTopic: optionalText(1000),
  preferredFormat: optionalText(200),
  market: optionalText(100),
  cta: optionalText(500),
  kpi: optionalText(500),
  status: z.enum(["active", "paused", "archived"]),
});

export const ObjectiveSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: optionalText(2000),
  kpi: optionalText(500),
  periodStart: optionalDate,
  periodEnd: optionalDate,
  status: z.enum(["active", "done", "archived"]),
});

export const BrandEntrySchema = z.object({
  section: z.string().min(1).max(40),
  title: z.string().trim().min(2, "Bắt buộc").max(300),
  body: z.string().max(20000),
  verification: z.enum(["verified", "pending", "outdated"]),
  source: optionalText(500),
  effectiveFrom: optionalDate,
  effectiveTo: optionalDate,
  tags: z.array(z.string().trim().max(40)).max(20),
});

export const PriceEntrySchema = z.object({
  serviceId: optionalUuid,
  marketKey: optionalText(20),
  route: z.string().trim().min(2, "Bắt buộc").max(200),
  weightBand: optionalText(200),
  price: z.string().trim().min(1, "Bắt buộc").max(100),
  unit: z.string().trim().min(1).max(40),
  transitTime: optionalText(200),
  includes: optionalText(1000),
  conditions: optionalText(2000),
  verification: z.enum(["verified", "pending", "outdated"]),
  source: optionalText(500),
  effectiveFrom: optionalDate,
  effectiveTo: optionalDate,
});

export const UserCreateSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
  name: z.string().trim().min(2, "Bắt buộc").max(120),
  role: z.string(),
  password: z.string().min(10, "Mật khẩu tối thiểu 10 ký tự").max(200),
});

export const MetricSchema = z.object({
  contentId: z.string().uuid(),
  platform: z.string().min(1).max(40),
  capturedAt: z.string().refine(isValidISODate, "Ngày không hợp lệ"),
  source: z.string().trim().min(2, "Ghi rõ nguồn số liệu").max(200),
  views: z.coerce.number().int().min(0).nullable().optional(),
  reach: z.coerce.number().int().min(0).nullable().optional(),
  impressions: z.coerce.number().int().min(0).nullable().optional(),
  engagement: z.coerce.number().int().min(0).nullable().optional(),
  reactions: z.coerce.number().int().min(0).nullable().optional(),
  comments: z.coerce.number().int().min(0).nullable().optional(),
  shares: z.coerce.number().int().min(0).nullable().optional(),
  saves: z.coerce.number().int().min(0).nullable().optional(),
  linkClicks: z.coerce.number().int().min(0).nullable().optional(),
  leads: z.coerce.number().int().min(0).nullable().optional(),
});

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Màu dạng #RRGGBB");

export const CampaignSchema = z
  .object({
    name: z.string().trim().min(2, "Bắt buộc").max(160),
    objective: optionalText(2000),
    bigIdea: optionalText(3000),
    keyMessage: optionalText(1000),
    targetAudience: optionalText(2000),
    markets: keyList,
    startDate: optionalDate,
    endDate: optionalDate,
    status: z.enum(["planned", "active", "paused", "done", "cancelled"]),
    budgetNote: optionalText(1000),
    kpi: optionalText(2000),
    color: hexColor.default("#f97316"),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { message: "Ngày kết thúc phải sau ngày bắt đầu", path: ["endDate"] });

const metricKey = z.string().trim().regex(/^[a-z][a-z0-9_]{1,39}$/, "Mã chỉ số: chữ thường, số, gạch dưới");

export const ChannelMetricSchema = z
  .object({
    platform: z.string().trim().min(1).max(40),
    metric: metricKey,
    periodStart: z.string().refine(isValidISODate, "Ngày không hợp lệ"),
    periodEnd: z.string().refine(isValidISODate, "Ngày không hợp lệ"),
    value: z.coerce.number().min(0, "Không âm").max(1e12),
    source: z.string().trim().min(2, "Ghi rõ nguồn số liệu").max(200),
    note: optionalText(500),
  })
  .refine((v) => v.periodEnd >= v.periodStart, { message: "Ngày kết thúc phải sau ngày bắt đầu", path: ["periodEnd"] });

export const KpiTargetSchema = z.object({
  platform: z.string().trim().min(1).max(40),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Kỳ dạng YYYY-MM"),
  metric: metricKey,
  target: z.coerce.number().min(0, "Không âm").max(1e12),
  status: z.enum(["proposed", "approved"]),
  note: optionalText(500),
});
