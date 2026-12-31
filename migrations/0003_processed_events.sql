-- 0003_processed_events: Stripe event ids already fulfilled (the site webhook
-- and the platform relay both fulfill; a delivery seen once is skipped).
CREATE TABLE IF NOT EXISTS shipsite_processed_events(id TEXT PRIMARY KEY, created_at INTEGER);
