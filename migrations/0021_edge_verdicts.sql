-- Auto-sealed Edge Verdict snapshots + outcome reconciliation.
-- Verdicts (STRONG/FOLLOW long|short) are sealed daily by the reconcile cron
-- and scored for directional correctness once their 7D/30D windows elapse.
-- outcome: 'correct' | 'incorrect' | 'flat' — signed return beyond ±0.05% tie band.

CREATE TABLE IF NOT EXISTS edge_verdicts (
  hash TEXT PRIMARY KEY,
  asset_id INTEGER NOT NULL,
  symbol TEXT NOT NULL,
  asset_name TEXT,
  label TEXT NOT NULL,
  side TEXT NOT NULL,
  score REAL,
  confidence TEXT,
  spot_price REAL,
  drivers TEXT,
  snapshot_json TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  created_at INTEGER DEFAULT (strftime('%s', 'now')),
  reconciled_7d_price REAL,
  reconciled_7d_return_pct REAL,
  reconciled_7d_outcome TEXT,
  reconciled_7d_at TEXT,
  reconciled_30d_price REAL,
  reconciled_30d_return_pct REAL,
  reconciled_30d_outcome TEXT,
  reconciled_30d_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_edge_verdicts_created ON edge_verdicts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_edge_verdicts_asset ON edge_verdicts(asset_id, created_at DESC);
