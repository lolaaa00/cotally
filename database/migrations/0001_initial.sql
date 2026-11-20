-- COTALLY D1 schema v1.
-- D1 is a discovery/metadata cache only. Nothing here defines, gates or overrides financial entitlements:
-- the CotallyOrders contract is the sole source of truth for terms, status and claims.
-- Addresses are stored lowercase (0x + 40 hex) for lookup; display layers checksum them.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_info (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- Content-addressed, immutable offer metadata. content_hash = keccak256(UTF-8(canonical_json)).
CREATE TABLE IF NOT EXISTS offer_metadata (
  content_hash TEXT PRIMARY KEY CHECK (length(content_hash) = 66),
  canonical_json TEXT NOT NULL CHECK (length(canonical_json) <= 16384),
  submitted_by TEXT NOT NULL CHECK (length(submitted_by) = 42),
  created_at TEXT NOT NULL
);

-- On-chain offers, inserted ONLY from a verified OrderCreated log (indexer or receipt-proven link).
CREATE TABLE IF NOT EXISTS offers (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL CHECK (length(contract_address) = 42),
  order_id TEXT NOT NULL,
  order_id_num INTEGER NOT NULL,
  offer_hash TEXT NOT NULL CHECK (length(offer_hash) = 66),
  merchant_wallet TEXT NOT NULL CHECK (length(merchant_wallet) = 42),
  payout_recipient TEXT NOT NULL CHECK (length(payout_recipient) = 42),
  base_unit_price TEXT NOT NULL,
  min_units INTEGER NOT NULL,
  max_units INTEGER NOT NULL,
  funding_deadline INTEGER NOT NULL,
  acceptance_deadline INTEGER NOT NULL,
  tiers_json TEXT NOT NULL,
  created_tx_hash TEXT NOT NULL CHECK (length(created_tx_hash) = 66),
  created_block INTEGER NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('indexer', 'receipt')),
  indexed_at TEXT NOT NULL,
  PRIMARY KEY (chain_id, contract_address, order_id)
);
CREATE INDEX IF NOT EXISTS idx_offers_merchant ON offers (chain_id, merchant_wallet);
CREATE INDEX IF NOT EXISTS idx_offers_discovery ON offers (chain_id, contract_address, order_id_num DESC);
CREATE INDEX IF NOT EXISTS idx_offers_hash ON offers (offer_hash);

-- Latest reconciled snapshot of each order from a direct contract read (display only, never authoritative).
CREATE TABLE IF NOT EXISTS order_snapshots (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  order_id TEXT NOT NULL,
  status INTEGER NOT NULL,
  total_units INTEGER NOT NULL,
  total_deposits TEXT NOT NULL,
  clearing_price TEXT NOT NULL,
  merchant_entitlement TEXT NOT NULL,
  total_withdrawn TEXT NOT NULL,
  merchant_claimed INTEGER NOT NULL,
  read_at_block INTEGER NOT NULL,
  read_at TEXT NOT NULL,
  consistent INTEGER NOT NULL DEFAULT 1,
  inconsistency TEXT,
  PRIMARY KEY (chain_id, contract_address, order_id),
  FOREIGN KEY (chain_id, contract_address, order_id) REFERENCES offers (chain_id, contract_address, order_id) ON DELETE CASCADE
);

-- Raw decoded event projection, deduplicated by (chain, tx, logIndex). block_hash supports reorg detection.
CREATE TABLE IF NOT EXISTS chain_events (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  block_number INTEGER NOT NULL,
  block_hash TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL,
  event_name TEXT NOT NULL,
  order_id TEXT,
  actor TEXT,
  amount TEXT,
  units INTEGER,
  payload_json TEXT NOT NULL,
  indexed_at TEXT NOT NULL,
  PRIMARY KEY (chain_id, tx_hash, log_index)
);
CREATE INDEX IF NOT EXISTS idx_events_order ON chain_events (chain_id, contract_address, order_id, block_number, log_index);
CREATE INDEX IF NOT EXISTS idx_events_actor ON chain_events (chain_id, actor);
CREATE INDEX IF NOT EXISTS idx_events_block ON chain_events (chain_id, contract_address, block_number);

CREATE TABLE IF NOT EXISTS indexer_cursors (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  last_scanned_block INTEGER NOT NULL,
  last_scanned_hash TEXT,
  last_success_at TEXT,
  PRIMARY KEY (chain_id, contract_address)
);

CREATE TABLE IF NOT EXISTS indexer_health (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('OK', 'DEGRADED', 'RPC_UNAVAILABLE', 'REORG_RECONCILIATION', 'NOT_CONFIGURED', 'INCONSISTENT')),
  head_block INTEGER,
  safe_block INTEGER,
  lag_blocks INTEGER,
  last_run_at TEXT NOT NULL,
  last_error TEXT,
  last_run_events INTEGER NOT NULL DEFAULT 0,
  last_run_ms INTEGER,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (chain_id, contract_address)
);

-- Bounded reconciliation journal for detected reorgs / inconsistencies.
CREATE TABLE IF NOT EXISTS reconciliation_journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('REORG', 'INCONSISTENT_SNAPSHOT', 'RECEIPT_FAILED')),
  from_block INTEGER,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_nonces (
  nonce_hash TEXT PRIMARY KEY,
  wallet TEXT NOT NULL CHECK (length(wallet) = 42),
  chain_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('offer.metadata.submit', 'merchant.profile.update')),
  subject TEXT NOT NULL,
  domain TEXT NOT NULL,
  uri TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_nonces_expiry ON auth_nonces (expires_at);

CREATE TABLE IF NOT EXISTS merchant_profiles (
  wallet TEXT PRIMARY KEY CHECK (length(wallet) = 42),
  display_name TEXT NOT NULL CHECK (length(display_name) <= 80),
  bio TEXT NOT NULL DEFAULT '' CHECK (length(bio) <= 500),
  website TEXT NOT NULL DEFAULT '' CHECK (length(website) <= 200),
  contact TEXT NOT NULL DEFAULT '' CHECK (length(contact) <= 120),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL CHECK (category IN ('bug', 'merchant_interest', 'buyer_experience', 'other')),
  message TEXT NOT NULL CHECK (length(message) <= 2000),
  chain_id INTEGER,
  order_id TEXT,
  contact TEXT CHECK (contact IS NULL OR length(contact) <= 120),
  created_at TEXT NOT NULL
);

-- Aggregates recomputed by the indexer from chain_events (cheap reads for /metrics/public).
CREATE TABLE IF NOT EXISTS public_metrics (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  metric TEXT NOT NULL,
  value TEXT NOT NULL,
  computed_at TEXT NOT NULL,
  as_of_block INTEGER NOT NULL,
  PRIMARY KEY (chain_id, contract_address, metric)
);

-- Fixed-window rate limiting for write endpoints. key = sha256(salt|ip|route).
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
);

INSERT OR IGNORE INTO schema_info (version, applied_at) VALUES (1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
