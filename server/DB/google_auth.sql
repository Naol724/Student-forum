-- Run once in Supabase SQL Editor for Google login support

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_unique
  ON users (google_id)
  WHERE google_id IS NOT NULL;

-- Google users may not have a local password
ALTER TABLE users
  ALTER COLUMN password DROP NOT NULL;

-- Email may be longer for some Google accounts
ALTER TABLE users
  ALTER COLUMN email TYPE VARCHAR(255);
