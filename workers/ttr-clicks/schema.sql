CREATE TABLE IF NOT EXISTS badge_clicks (
  event_id TEXT PRIMARY KEY,
  clicked_at INTEGER NOT NULL,
  placement TEXT NOT NULL CHECK (placement IN ('homepage', 'game')),
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0, 1))
);
CREATE INDEX IF NOT EXISTS badge_clicks_time ON badge_clicks(clicked_at);
