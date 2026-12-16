-- Persisted SHA-256 sealed Social Edge thesis snapshots from Centaur divergences.
-- Commits smart-money vs crowd positioning + source post URLs before outcome resolution.

CREATE TABLE IF NOT EXISTS edge_theses (
  hash TEXT PRIMARY KEY,
  asset_id INTEGER NOT NULL,
  symbol TEXT NOT NULL,
  asset_name TEXT,
  gap REAL,
  spot_price REAL,
  smart_direction TEXT,
  smart_open_return REAL,
  crowd_direction TEXT,
  crowd_open_return REAL,
  source_urls TEXT,
  snapshot_json TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  created_at INTEGER DEFAULT (strftime('%s', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_edge_theses_created ON edge_theses(created_at DESC);
