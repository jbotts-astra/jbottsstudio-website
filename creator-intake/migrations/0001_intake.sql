CREATE TABLE IF NOT EXISTS creator_applications (
  id TEXT PRIMARY KEY,
  creator TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('YouTube', 'TikTok', 'Twitch', 'Instagram', 'Other')),
  channel_url TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  consent_version TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'contacted', 'accepted', 'declined')),
  UNIQUE (contact_email, channel_url)
);
CREATE INDEX IF NOT EXISTS creator_application_review_idx ON creator_applications(review_status, submitted_at);
CREATE INDEX IF NOT EXISTS creator_application_retention_idx ON creator_applications(submitted_at);

CREATE TABLE IF NOT EXISTS application_rate_limits (
  day TEXT NOT NULL,
  marker TEXT NOT NULL,
  count INTEGER NOT NULL CHECK (count > 0),
  PRIMARY KEY (day, marker)
);
