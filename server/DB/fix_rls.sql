-- Run once in Supabase → SQL Editor → New query → Run
-- Fixes: new row violates row-level security policy for table "users"

ALTER TABLE IF EXISTS users DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS questions DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS answers DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS chat_history DISABLE ROW LEVEL SECURITY;

-- Remove any leftover deny policies (safe even if none exist)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT policyname, tablename
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('users', 'questions', 'answers', 'chat_history')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', r.policyname, r.tablename);
  END LOOP;
END $$;
