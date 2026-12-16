-- Automated 7D and 30D outcome reconciliation fields for persisted Social Edge theses.
-- Records observed spot price, raw price return %, winning side ('smart' | 'crowd' | 'tie'),
-- and UTC timestamp once a sealed thesis reaches its 7-day or 30-day evaluation window.

ALTER TABLE edge_theses ADD COLUMN reconciled_7d_price REAL;
ALTER TABLE edge_theses ADD COLUMN reconciled_7d_return_pct REAL;
ALTER TABLE edge_theses ADD COLUMN reconciled_7d_winner TEXT;
ALTER TABLE edge_theses ADD COLUMN reconciled_7d_at TEXT;

ALTER TABLE edge_theses ADD COLUMN reconciled_30d_price REAL;
ALTER TABLE edge_theses ADD COLUMN reconciled_30d_return_pct REAL;
ALTER TABLE edge_theses ADD COLUMN reconciled_30d_winner TEXT;
ALTER TABLE edge_theses ADD COLUMN reconciled_30d_at TEXT;
