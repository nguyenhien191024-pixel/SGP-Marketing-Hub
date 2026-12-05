-- Enable Row Level Security on every app table and close the Supabase Data API.
-- The app only queries Postgres from the server as the table owner (bypasses RLS), so no policies
-- are created for anon/authenticated: Data API access is denied by default.
-- Role-dependent statements are skipped on plain Postgres / PGlite where those roles do not exist.
DO $$
DECLARE
  t record;
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_auth boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    IF has_anon THEN EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', t.tablename); END IF;
    IF has_auth THEN EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', t.tablename); END IF;
  END LOOP;
  IF has_anon AND EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA drizzle FROM anon';
  END IF;
  IF has_auth AND EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA drizzle FROM authenticated';
  END IF;
END $$;
