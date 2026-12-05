import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ------------------------------------------------------------------ */
/* Team & system                                                       */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    role: text("role").notNull().default("viewer"),
    passwordHash: text("password_hash"),
    /** Supabase Auth user id when AUTH_PROVIDER=supabase */
    externalId: text("external_id"),
    active: boolean("active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_idx").on(sql`lower(${t.email})`)],
);

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

export const platforms = pgTable("platforms", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  color: text("color").notNull().default("#64748b"),
  accountName: text("account_name"),
  accountUrl: text("account_url"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const markets = pgTable("markets", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  region: text("region"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const services = pgTable("services", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Production workflow columns. `key` values of system statuses are referenced by business rules. */
export const workflowStatuses = pgTable("workflow_statuses", {
  key: text("key").primaryKey(),
  label: text("label").notNull(),
  color: text("color").notNull().default("#64748b"),
  sortOrder: integer("sort_order").notNull().default(0),
  isSystem: boolean("is_system").notNull().default(false),
  /** Moving content into this status requires approval_status = approved */
  requiresApproval: boolean("requires_approval").notNull().default(false),
  /** Counts as "done" for overdue tracking */
  isDone: boolean("is_done").notNull().default(false),
});

/* ------------------------------------------------------------------ */
/* Brand Knowledge Base                                                */
/* ------------------------------------------------------------------ */

export const brandEntries = pgTable(
  "brand_entries",
  {
    id: id(),
    section: text("section").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    /** verified | pending | outdated */
    verification: text("verification").notNull().default("pending"),
    source: text("source"),
    verifiedBy: text("verified_by"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    effectiveFrom: date("effective_from", { mode: "string" }),
    effectiveTo: date("effective_to", { mode: "string" }),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    version: integer("version").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedById: uuid("updated_by_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("brand_entries_section_idx").on(t.section)],
);

export const brandEntryVersions = pgTable("brand_entry_versions", {
  id: id(),
  entryId: uuid("entry_id")
    .notNull()
    .references(() => brandEntries.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  verification: text("verification").notNull(),
  source: text("source"),
  changedById: uuid("changed_by_id"),
  createdAt: createdAt(),
});

/** Structured price list. Never hard-coded in the app — always read from here. */
export const priceEntries = pgTable("price_entries", {
  id: id(),
  serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
  marketKey: text("market_key"),
  route: text("route").notNull(),
  weightBand: text("weight_band"),
  price: text("price").notNull(),
  unit: text("unit").notNull().default("VND/kg"),
  transitTime: text("transit_time"),
  includes: text("includes"),
  conditions: text("conditions"),
  verification: text("verification").notNull().default("pending"),
  source: text("source"),
  effectiveFrom: date("effective_from", { mode: "string" }),
  effectiveTo: date("effective_to", { mode: "string" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ------------------------------------------------------------------ */
/* Strategy                                                            */
/* ------------------------------------------------------------------ */

export const objectives = pgTable("objectives", {
  id: id(),
  title: text("title").notNull(),
  description: text("description"),
  kpi: text("kpi"),
  periodStart: date("period_start", { mode: "string" }),
  periodEnd: date("period_end", { mode: "string" }),
  status: text("status").notNull().default("active"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const pillars = pgTable("pillars", {
  id: id(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  objectiveId: uuid("objective_id").references(() => objectives.id, { onDelete: "set null" }),
  strategicObjective: text("strategic_objective"),
  targetAudience: text("target_audience"),
  customerInsight: text("customer_insight"),
  keyMessage: text("key_message"),
  touchpoint: text("touchpoint"),
  desiredAction: text("desired_action"),
  funnelStage: text("funnel_stage"),
  kpi: text("kpi"),
  /** Planned share of content, 0-100 */
  targetShare: integer("target_share").notNull().default(0),
  platforms: text("platforms").array().notNull().default(sql`'{}'::text[]`),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  status: text("status").notNull().default("active"),
  color: text("color").notNull().default("#1d4ed8"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const angles = pgTable("angles", {
  id: id(),
  pillarId: uuid("pillar_id")
    .notNull()
    .references(() => pillars.id, { onDelete: "cascade" }),
  code: text("code"),
  name: text("name").notNull(),
  touchpoint: text("touchpoint"),
  suggestedTopic: text("suggested_topic"),
  preferredFormat: text("preferred_format"),
  market: text("market"),
  cta: text("cta"),
  kpi: text("kpi"),
  status: text("status").notNull().default("active"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const insights = pgTable("insights", {
  id: id(),
  segment: text("segment"),
  statement: text("statement").notNull(),
  painPoint: text("pain_point"),
  barrier: text("barrier"),
  trigger: text("trigger"),
  /** fact = verified by real data/interviews; hypothesis = research assumption */
  evidence: text("evidence").notNull().default("hypothesis"),
  source: text("source"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const campaigns = pgTable("campaigns", {
  id: id(),
  name: text("name").notNull(),
  objective: text("objective"),
  bigIdea: text("big_idea"),
  keyMessage: text("key_message"),
  targetAudience: text("target_audience"),
  markets: text("markets").array().notNull().default(sql`'{}'::text[]`),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  status: text("status").notNull().default("planned"),
  budgetNote: text("budget_note"),
  kpi: text("kpi"),
  color: text("color").notNull().default("#f97316"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ------------------------------------------------------------------ */
/* Ideas & content                                                     */
/* ------------------------------------------------------------------ */

export const ideas = pgTable("ideas", {
  id: id(),
  title: text("title").notNull(),
  hook: text("hook"),
  concept: text("concept"),
  trendingFormat: text("trending_format"),
  referenceUrl: text("reference_url"),
  insight: text("insight"),
  pillarId: uuid("pillar_id").references(() => pillars.id, { onDelete: "set null" }),
  angleId: uuid("angle_id").references(() => angles.id, { onDelete: "set null" }),
  markets: text("markets").array().notNull().default(sql`'{}'::text[]`),
  platforms: text("platforms").array().notNull().default(sql`'{}'::text[]`),
  priority: text("priority").notNull().default("medium"),
  /** new | shortlisted | converted | archived */
  status: text("status").notNull().default("new"),
  tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
  notes: text("notes"),
  contentId: uuid("content_id"),
  createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type ScriptScene = {
  id: string;
  scene: string;
  duration: string;
  voiceOver: string;
  onScreenText: string;
  visual: string;
  footage: string;
  motionGraphic: string;
  editingEffect: string;
  soundEffect: string;
  reference: string;
  notes: string;
};

export const contentItems = pgTable(
  "content_items",
  {
    id: id(),
    seq: serial("seq").notNull(),
    title: text("title").notNull(),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    pillarId: uuid("pillar_id").references(() => pillars.id, { onDelete: "set null" }),
    angleId: uuid("angle_id").references(() => angles.id, { onDelete: "set null" }),
    ideaId: uuid("idea_id"),
    topic: text("topic"),
    insight: text("insight"),
    objective: text("objective"),
    funnelStage: text("funnel_stage"),
    markets: text("markets").array().notNull().default(sql`'{}'::text[]`),
    platforms: text("platforms").array().notNull().default(sql`'{}'::text[]`),
    format: text("format"),
    contentType: text("content_type").notNull().default("facebook_caption"),
    hook: text("hook"),
    caption: text("caption"),
    formula: text("formula"),
    script: jsonb("script").$type<ScriptScene[]>().notNull().default(sql`'[]'::jsonb`),
    cta: text("cta"),
    hashtags: text("hashtags"),
    designBrief: text("design_brief"),
    motionBrief: text("motion_brief"),
    referenceLink: text("reference_link"),
    footageLink: text("footage_link"),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    designerId: uuid("designer_id").references(() => users.id, { onDelete: "set null" }),
    editorId: uuid("editor_id").references(() => users.id, { onDelete: "set null" }),
    startDate: date("start_date", { mode: "string" }),
    deadline: date("deadline", { mode: "string" }),
    publishDate: date("publish_date", { mode: "string" }),
    /** HH:mm, Asia/Ho_Chi_Minh */
    publishTime: text("publish_time"),
    status: text("status").notNull().default("idea"),
    priority: text("priority").notNull().default("medium"),
    /** none | pending | approved | changes_requested | rejected */
    approvalStatus: text("approval_status").notNull().default("none"),
    feedback: text("feedback"),
    publishedUrl: text("published_url"),
    performanceNote: text("performance_note"),
    notes: text("notes"),
    verificationNote: text("verification_note"),
    recurrenceGroup: uuid("recurrence_group"),
    sortOrder: integer("sort_order").notNull().default(0),
    currentRevision: integer("current_revision").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("content_publish_date_idx").on(t.publishDate),
    index("content_status_idx").on(t.status),
    index("content_pillar_idx").on(t.pillarId),
  ],
);

/** Platform-specific adaptation of one content idea (Facebook vs TikTok vs Website ...). */
export const contentVersions = pgTable("content_versions", {
  id: id(),
  contentId: uuid("content_id")
    .notNull()
    .references(() => contentItems.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  hook: text("hook"),
  caption: text("caption"),
  cta: text("cta"),
  hashtags: text("hashtags"),
  publishDate: date("publish_date", { mode: "string" }),
  publishTime: text("publish_time"),
  publishedUrl: text("published_url"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Immutable snapshots used by Content Studio version history and approval comparison. */
export const contentRevisions = pgTable("content_revisions", {
  id: id(),
  contentId: uuid("content_id")
    .notNull()
    .references(() => contentItems.id, { onDelete: "cascade" }),
  revision: integer("revision").notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  note: text("note"),
  createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

export const checklistItems = pgTable("checklist_items", {
  id: id(),
  contentId: uuid("content_id")
    .notNull()
    .references(() => contentItems.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  done: boolean("done").notNull().default(false),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  dueDate: date("due_date", { mode: "string" }),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const comments = pgTable("comments", {
  id: id(),
  contentId: uuid("content_id")
    .notNull()
    .references(() => contentItems.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const attachments = pgTable("attachments", {
  id: id(),
  contentId: uuid("content_id")
    .notNull()
    .references(() => contentItems.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  url: text("url").notNull(),
  kind: text("kind").notNull().default("link"),
  addedById: uuid("added_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

export const approvalRequests = pgTable(
  "approval_requests",
  {
    id: id(),
    contentId: uuid("content_id")
      .notNull()
      .references(() => contentItems.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull(),
    /** internal | client */
    stage: text("stage").notNull().default("internal"),
    requestedById: uuid("requested_by_id").references(() => users.id, { onDelete: "set null" }),
    reviewerId: uuid("reviewer_id").references(() => users.id, { onDelete: "set null" }),
    /** pending | approved | changes_requested | rejected | cancelled */
    status: text("status").notNull().default("pending"),
    message: text("message"),
    decisionNote: text("decision_note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("approval_status_idx").on(t.status)],
);

/* ------------------------------------------------------------------ */
/* Measurement (manual input / CSV import in Phase 1)                  */
/* ------------------------------------------------------------------ */

export const contentMetrics = pgTable("content_metrics", {
  id: id(),
  contentId: uuid("content_id")
    .notNull()
    .references(() => contentItems.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  capturedAt: date("captured_at", { mode: "string" }).notNull(),
  views: integer("views"),
  reach: integer("reach"),
  impressions: integer("impressions"),
  engagement: integer("engagement"),
  reactions: integer("reactions"),
  comments: integer("comments"),
  shares: integer("shares"),
  saves: integer("saves"),
  linkClicks: integer("link_clicks"),
  leads: integer("leads"),
  source: text("source").notNull(),
  createdAt: createdAt(),
});

/** Page/channel level metric for a period (e.g. Meta Business Suite monthly Views). */
export const channelMetrics = pgTable("channel_metrics", {
  id: id(),
  platform: text("platform").notNull(),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  metric: text("metric").notNull(),
  value: numeric("value", { mode: "number" }).notNull(),
  source: text("source").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

export const kpiTargets = pgTable("kpi_targets", {
  id: id(),
  platform: text("platform").notNull(),
  /** YYYY-MM */
  period: text("period").notNull(),
  metric: text("metric").notNull(),
  target: numeric("target", { mode: "number" }).notNull(),
  /** proposed | approved */
  status: text("status").notNull().default("proposed"),
  note: text("note"),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Notifications & audit                                               */
/* ------------------------------------------------------------------ */

export const notifications = pgTable("notifications", {
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body"),
  link: text("link"),
  read: boolean("read").notNull().default(false),
  createdAt: createdAt(),
});

export const activityLog = pgTable(
  "activity_log",
  {
    id: id(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    summary: text("summary"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("activity_entity_idx").on(t.entityType, t.entityId)],
);

/** Personal saved filters ("views") per page, e.g. /calendar?view=table&tab=overdue&pillar=… */
export const savedViews = pgTable(
  "saved_views",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    page: text("page").notNull(),
    name: text("name").notNull(),
    query: text("query").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("saved_views_user_page_idx").on(t.userId, t.page)],
);

export type User = typeof users.$inferSelect;
export type ContentItem = typeof contentItems.$inferSelect;
export type Pillar = typeof pillars.$inferSelect;
export type Angle = typeof angles.$inferSelect;
export type Idea = typeof ideas.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type BrandEntry = typeof brandEntries.$inferSelect;
export type PriceEntry = typeof priceEntries.$inferSelect;
export type WorkflowStatus = typeof workflowStatuses.$inferSelect;
export type ApprovalRequest = typeof approvalRequests.$inferSelect;
export type SavedView = typeof savedViews.$inferSelect;
