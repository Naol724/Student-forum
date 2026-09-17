-- =============================================
-- REQUIRED for Google login (run once in Supabase)
-- Supabase Dashboard → SQL Editor → New query → Run
-- Project: Settings → API → Project URL ref
-- =============================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_unique
  ON users (google_id)
  WHERE google_id IS NOT NULL;

ALTER TABLE users
  ALTER COLUMN password DROP NOT NULL;

ALTER TABLE users
  ALTER COLUMN email TYPE VARCHAR(255);

-- Optional: confirm column exists
-- SELECT column_name FROM information_schema.columns
-- WHERE table_name = 'users' AND column_name = 'google_id';
