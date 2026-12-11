-- 0001_init: the approved backend contract's tables (sessions, users, orders,
-- plans, contact messages) plus the events table the pages post to.
CREATE TABLE IF NOT EXISTS shipsite_sessions(token TEXT PRIMARY KEY, user_id TEXT, email TEXT, created_at INTEGER, expires_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON shipsite_sessions(expires_at);
CREATE TABLE IF NOT EXISTS shipsite_users(id TEXT PRIMARY KEY, email TEXT UNIQUE, stripe_customer_id TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS shipsite_orders(id TEXT PRIMARY KEY, user_id TEXT, tier TEXT, period TEXT, status TEXT, created_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_orders_user ON shipsite_orders(user_id);
CREATE TABLE IF NOT EXISTS shipsite_plans(user_id TEXT PRIMARY KEY, tier TEXT, status TEXT, stripe_subscription_id TEXT, renews_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_plans_sub ON shipsite_plans(stripe_subscription_id);
-- Studio inbox shape (id "msg_<16 hex>", path, payload JSON, ISO created_at),
-- with the contract's own columns beside them.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages(id TEXT PRIMARY KEY, path TEXT, payload TEXT, name TEXT, email TEXT, message TEXT, topic TEXT, created_at TEXT);
CREATE INDEX IF NOT EXISTS idx_contact_created ON shipsite_contact_messages(created_at);
CREATE TABLE IF NOT EXISTS shipsite_events(id TEXT PRIMARY KEY, sid TEXT, name TEXT, path TEXT, props TEXT, created_at TEXT, occurred_at TEXT);
CREATE INDEX IF NOT EXISTS idx_events_created ON shipsite_events(created_at);
