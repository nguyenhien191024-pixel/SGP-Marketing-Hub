-- SGP Marketing Hub — Row Level Security for Supabase
--
-- Architecture: the app talks to Postgres ONLY from the Next.js server (server actions / route handlers)
-- using DATABASE_URL. Authorization is enforced server-side by requirePermission() (src/lib/auth/dal.ts).
--
-- The browser never queries the database directly, so the Supabase Data API (PostgREST) must not expose
-- any business data to the `anon` or `authenticated` roles. We enable RLS on every table and create
-- NO policies for those roles: Data API requests are denied by default.
-- The server connects as the `postgres` role (table owner), which bypasses RLS.
--
-- Applied automatically by migration drizzle/0001_enable_rls.sql. Manual re-run (optional):  psql "$DATABASE_URL" -f supabase/rls.sql
-- Re-run whenever a new table is added (and add it below).

alter table public."activity_log" enable row level security;
alter table public."angles" enable row level security;
alter table public."app_settings" enable row level security;
alter table public."approval_requests" enable row level security;
alter table public."attachments" enable row level security;
alter table public."brand_entries" enable row level security;
alter table public."brand_entry_versions" enable row level security;
alter table public."campaigns" enable row level security;
alter table public."channel_metrics" enable row level security;
alter table public."checklist_items" enable row level security;
alter table public."comments" enable row level security;
alter table public."content_items" enable row level security;
alter table public."content_metrics" enable row level security;
alter table public."content_revisions" enable row level security;
alter table public."content_versions" enable row level security;
alter table public."ideas" enable row level security;
alter table public."insights" enable row level security;
alter table public."kpi_targets" enable row level security;
alter table public."markets" enable row level security;
alter table public."notifications" enable row level security;
alter table public."objectives" enable row level security;
alter table public."pillars" enable row level security;
alter table public."platforms" enable row level security;
alter table public."price_entries" enable row level security;
alter table public."services" enable row level security;
alter table public."saved_views" enable row level security;
alter table public."users" enable row level security;
alter table public."workflow_statuses" enable row level security;

-- Defence in depth: remove Data API privileges entirely.
revoke all on table public."activity_log" from anon, authenticated;
revoke all on table public."angles" from anon, authenticated;
revoke all on table public."app_settings" from anon, authenticated;
revoke all on table public."approval_requests" from anon, authenticated;
revoke all on table public."attachments" from anon, authenticated;
revoke all on table public."brand_entries" from anon, authenticated;
revoke all on table public."brand_entry_versions" from anon, authenticated;
revoke all on table public."campaigns" from anon, authenticated;
revoke all on table public."channel_metrics" from anon, authenticated;
revoke all on table public."checklist_items" from anon, authenticated;
revoke all on table public."comments" from anon, authenticated;
revoke all on table public."content_items" from anon, authenticated;
revoke all on table public."content_metrics" from anon, authenticated;
revoke all on table public."content_revisions" from anon, authenticated;
revoke all on table public."content_versions" from anon, authenticated;
revoke all on table public."ideas" from anon, authenticated;
revoke all on table public."insights" from anon, authenticated;
revoke all on table public."kpi_targets" from anon, authenticated;
revoke all on table public."markets" from anon, authenticated;
revoke all on table public."notifications" from anon, authenticated;
revoke all on table public."objectives" from anon, authenticated;
revoke all on table public."pillars" from anon, authenticated;
revoke all on table public."platforms" from anon, authenticated;
revoke all on table public."price_entries" from anon, authenticated;
revoke all on table public."services" from anon, authenticated;
revoke all on table public."saved_views" from anon, authenticated;
revoke all on table public."users" from anon, authenticated;
revoke all on table public."workflow_statuses" from anon, authenticated;

-- Drizzle migration bookkeeping lives in its own schema; keep it private too.
revoke all on schema drizzle from anon, authenticated;
