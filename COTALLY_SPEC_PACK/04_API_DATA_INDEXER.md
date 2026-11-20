# API, Data Integrity and Chain Indexer Specification

**System of record:** QIE blockchain for finances | **Cache/index:** Cloudflare D1 | **API:** Hono Worker | **Version:** 1.0

## 1. Non-authority guarantee

The API cannot approve payments, spend funds, accept orders, alter price tiers, create token entitlements or stop claims. Every financial action goes from an injected wallet directly to the contract. DB records can describe and index on-chain events but are not allowed to define economic state.

## 2. Offer metadata transaction flow

1. Merchant prepares a JSON offer description with schema version, title, description, product type, units, terms, delivery method and delivery disclaimers. Exclude wallet secrets and personal delivery addresses.
2. Client canonicalises JSON using a specified deterministic algorithm, preferably **RFC 8785 JSON Canonicalization Scheme**, after validation of acceptable character/number types. Compute `offerHash = keccak256(UTF8(canonicalJson))` consistently using viem; prohibit noncanonical duplicated keys and unnecessary floats.
3. Merchant obtains a signed nonce-bound metadata submission challenge from the Worker, signs it, and submits the exact canonical bytes with hash and wallet signature.
4. Worker verifies chain, domain, purpose, nonce expiry, origin and signature; stores an immutable content-addressed metadata record keyed by hash. A different payload cannot overwrite the same key.
5. Merchant creates the blockchain order using the content hash. After a successful chain receipt, Worker links `(chainId, contractAddress, orderId)` to hash **only if** `OrderCreated` proves merchant and hash match.
6. The buyer UI recomputes the content hash and compares to the contract's `offerHash`. On mismatch, show `METADATA_HASH_MISMATCH` and do not imply the description is authenticated.

No central backend account should be able to rebind one order to a different offer hash. Absence of metadata must not prevent a refund or rebate claim.

## 3. API contract

Prefix `/api/v1`. Responses use `{ data, error, meta }` with an error code and retriable flag. Validate all inputs and impose finite content/pagination limits.

| Method and path | Purpose | Auth | Main constraints |
|---|---|---|---|
| `GET /health` | Worker/D1/RPC health summary | None | No secrets, bounded checks |
| `GET /indexer/status` | Last scanned block, lag, RPC and last successful scan | None | Clear staleness indicator |
| `GET /offers` | Indexed discoverable offers | None | Cursor/limit <=50, filtering, rate limits |
| `GET /offers/:chainId/:contract/:orderId` | Stored canonical metadata with chain-linked integrity result | None | Never claim on-chain verification without chain record |
| `POST /auth/challenge` | Single-use signing challenge | None | Rate limit, short TTL, domain/action/chain/wallet bound |
| `POST /offers/metadata` | Immutable metadata content | Signed wallet challenge | Body size cap, hash and signer verification |
| `POST /offers/link` | Link content hash to real order | Signed or chain-proven | Re-read order receipt/event; idempotent |
| `GET /orders/:chainId/:contract/:orderId/activity` | Filtered indexed event log | None | Show last block and indexing confidence |
| `GET /orders/:chainId/:contract/:orderId/receipt` | Display-oriented proof summary | None | Must separate index data and live chain |
| `GET /metrics/public` | Mainnet aggregates only by default | None | No invented users or fulfilled orders |
| `GET /merchants/:wallet` | Public profile | None | Unverified identity label |
| `PUT /merchants/:wallet` | Update public profile | Signed wallet challenge | One-time nonce, version/update limits |
| `POST /feedback` | Optional structured feedback | Optional bounded auth | No sensitive data required |

The exact path names may vary if implementation requires compatibility, but contract semantics and bounds must be preserved. Document the final OpenAPI or TypeScript/Zod interfaces.

## 4. Suggested D1 schema

```sql
CREATE TABLE metadata (
  content_hash TEXT PRIMARY KEY,
  canonical_json TEXT NOT NULL,
  merchant_wallet TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE offers (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  order_id TEXT NOT NULL,
  offer_hash TEXT NOT NULL,
  merchant_wallet TEXT NOT NULL,
  created_tx_hash TEXT NOT NULL,
  created_block INTEGER NOT NULL,
  PRIMARY KEY (chain_id, contract_address, order_id)
);
CREATE TABLE chain_events (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  block_number INTEGER NOT NULL,
  block_hash TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL,
  event_name TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  PRIMARY KEY (chain_id, tx_hash, log_index)
);
CREATE TABLE indexer_cursors (
  chain_id INTEGER NOT NULL,
  contract_address TEXT NOT NULL,
  last_scanned_block INTEGER NOT NULL,
  last_scanned_hash TEXT,
  last_success_at TEXT,
  PRIMARY KEY(chain_id, contract_address)
);
CREATE TABLE auth_nonces (
  nonce_hash TEXT PRIMARY KEY,
  wallet TEXT NOT NULL,
  chain_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  domain TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT
);
```

Add bounded merchant profiles, metrics and feedback tables and appropriate indexes. Treat this schema as a starting point requiring full migration/test coverage. Store addresses normalised for lookup and checksum-format for display, preserving their underlying bytes. Never store API private keys or user private keys in D1.

## 5. Authentication specification

Prefer EIP-4361 Sign-In with Ethereum-style messages or a documented EIP-712 typed challenge, validated with viem-compatible verification. Challenge must include exact domain, wallet, intended chain ID, action/purpose, unique nonce, issue/expiry time and an explicit origin/URI where relevant. Server checks single-use nonce atomically, signer equals authorised wallet, expiration, domain and chain. Use HTTPS in production. Support EOAs as P0; any contract wallet signature feature is separate and requires EIP-1271 tests if advertised. Do not use arbitrary unsigned JSON `wallet` fields as identity proof.

## 6. Chain indexer

- One scheduled Worker runs small batches with configuration-controlled per-invocation log scanning. Do not scan from genesis every run.
- Resume from `last_scanned_block`, with a finality/confirmation buffer chosen after measuring chain behaviour; **do not invent a universal QIE confirmation count**.
- Before committing an event, verify block identity and receipt success where APIs allow. Deduplicate by `(chain_id, tx_hash, log_index)` and record block hash for reorg reconciliation.
- On a hash mismatch or canonical chain disagreement, roll back/replay impacted indexed ranges; keep a bounded reconciliation journal.
- Check actual QIE `eth_getLogs` batch size and reliability. If unsupported or throttled, choose smaller ranges and backoff; do not fabricate indexed success.
- Split large tasks into sequential free-tier requests; measure CPU, RPC subrequests and D1 rows. Persist checkpoints only after rows are durably committed.
- Do not cache financial claimability as authoritative. Use direct live reads before a withdrawal or acceptance, and show indexing lag.
- Errors: `RPC_UNAVAILABLE`, `INDEXER_STALE`, `REORG_RECONCILIATION`, `UNKNOWN_ORDER`, `METADATA_MISSING`, `METADATA_HASH_MISMATCH`, `AUTH_CHALLENGE_INVALID`, `RATE_LIMITED`.

## 7. Cache and degraded mode

Offer discovery can use D1, but order details must expose direct-contract values where accessible. On D1/Worker outage, keep static app and direct chain actions available; present `INDEXER_UNAVAILABLE`, last known indexed timestamp and direct explorer URL. No API outage can modify withdrawal eligibility. Rate limits on API are not token spending restrictions.

## 8. Proof and test requirements

- Canonicalisation vectors, including Unicode, key ordering, nested structures and rejection of invalid numeric formats.
- Metadata hash mismatch tests; immutable metadata storage; merchant spoofing and replay rejection.
- Concurrent use of the same nonce; expiry, chain/domain mismatch; wrong wallet.
- Duplicate logs, out-of-order logs, reorganisation replay, failed receipts, RPC timeouts and pagination.
- D1 migration up/down-or-forward compatibility, index constraints and idempotence.
- Cross-chain order ID collision tests using composite chain/address/order key.
- Read-only financial fallback validated with API/D1 disabled.
