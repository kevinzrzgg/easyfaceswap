-- 0002: shipsite_sessions is rebuilt into the layout the platform auth module
-- (lib/shipsite-auth.mjs) writes and the site's /api/auth/me + /api/auth/logout
-- read: id, token_hash = SHA-256 hex of the shipsite_session cookie token,
-- user_sub, user_email, expires_at as an ISO time. Existing sessions from
-- 0001 (token hash + legacy user id + email + epoch expiry) are carried over
-- unchanged so they stay valid, keyed by the same token hash.
CREATE TABLE shipsite_sessions_v2(id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, user_sub TEXT NOT NULL, user_email TEXT, expires_at TEXT NOT NULL);
INSERT OR IGNORE INTO shipsite_sessions_v2(id, token_hash, user_sub, user_email, expires_at)
  SELECT token, token, COALESCE(user_id, ''), COALESCE(email, ''),
         strftime('%Y-%m-%dT%H:%M:%fZ', expires_at, 'unixepoch')
  FROM shipsite_sessions WHERE token IS NOT NULL AND token != '';
DROP TABLE shipsite_sessions;
ALTER TABLE shipsite_sessions_v2 RENAME TO shipsite_sessions;
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON shipsite_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON shipsite_sessions(expires_at);
-- Stripe event ids seen by the site's own webhook, shared with the relay's
-- dedupe so one event id is processed once across both paths.
CREATE TABLE IF NOT EXISTS shipsite_relay_events(event_id TEXT PRIMARY KEY, type TEXT, order_id TEXT, created_at_ms INTEGER NOT NULL);
