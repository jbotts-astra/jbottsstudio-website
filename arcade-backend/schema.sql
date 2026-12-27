CREATE TABLE IF NOT EXISTS daily_claims (
 player_id TEXT NOT NULL,
 claim_day TEXT NOT NULL,
 claim_id TEXT NOT NULL UNIQUE,
 claimed_at INTEGER NOT NULL,
 PRIMARY KEY(player_id,claim_day)
);

-- One immutable scratch result and one redemption per issued UTC day.
CREATE TABLE IF NOT EXISTS scratch_results (
 claim_id TEXT PRIMARY KEY REFERENCES daily_claims(claim_id),
 prize_json TEXT NOT NULL,
 grid_json TEXT NOT NULL,
 revealed_at INTEGER
);
