-- 0002_auth_sessions: the columns the platform auth module
-- (lib/shipsite-auth.mjs) writes and reads on shipsite_sessions
-- (id, token_hash, user_sub, user_email). Existing direct-login rows keep
-- working: the token column already holds the SHA-256 hex of the cookie
-- token, and the backfill copies it and the account columns into the new
-- names, so sessions created before this migration stay valid.
ALTER TABLE shipsite_sessions ADD COLUMN id TEXT;
ALTER TABLE shipsite_sessions ADD COLUMN token_hash TEXT;
ALTER TABLE shipsite_sessions ADD COLUMN user_sub TEXT;
ALTER TABLE shipsite_sessions ADD COLUMN user_email TEXT;
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON shipsite_sessions(token_hash);
UPDATE shipsite_sessions SET token_hash = token, user_sub = user_id, user_email = email
  WHERE token_hash IS NULL AND token IS NOT NULL;
