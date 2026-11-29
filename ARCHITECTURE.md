# Architecture

```
Browser — Next.js static export on Cloudflare Pages
  ├─ injected EIP-1193 wallet (EIP-6963 discovery; QIE Wallet via rdns me.qiewallet or window.qie)
  │    └─ signs every state change → QIE RPC → CotallyOrders → QUSDC (MockQUSDC in local tests)
  ├─ viem public client → QIE RPC        (authoritative money state: terms, status, positions, claims)
  └─ fetch → Hono Worker /api/v1 → D1   (descriptions, discovery index, metrics; non-authoritative)
                └─ cron every 2 min: bounded eth_getLogs indexer → QIE RPC
```

**Trust boundary.** The contract is the only authority for terms, status and entitlements. The API cannot spend, accept, reprice or block anything. If the API or D1 fails, the order, receipt and dashboard pages fall back to direct chain reads, and claims still work. The E2E test "API outage" proves this.

## Repository

| Path | Contents |
|---|---|
| `packages/contracts` | `CotallyOrders.sol`, `MockQUSDC.sol` (local tests only), adversarial test tokens, Hardhat 3 tests (unit, boundary, adversarial, exposure caps, differential fuzz) |
| `packages/shared` | Merchant economics engine (cliffs, profit floor, corrections), RFC 8785 canonicalisation, offer schema and hash, bigint money and pricing mirrors, SIWE auth message, API and release schemas |
| `packages/chain` | ABIs (generated), QIE chain definitions, deployment manifests, event decoding |
| `apps/api` | Hono Worker: auth, metadata, receipt-proven linking, discovery, receipts, metrics, indexer |
| `apps/web` | Next.js App Router static app: `/`, `/explore`, `/create`, `/order?id=`, `/dashboard`, `/receipt?id=`, `/help`, `/terms`, `/privacy`, `/status` |
| `database/migrations` | D1 schema |
| `tests/e2e` | Playwright specs, local stack bootstrap, injected test wallet |
| `scripts` | Cross-platform Node scripts: setup, deploy, Mainnet readiness and deploy, canary funding and canary, fork rehearsal, security, preflight, report |
| `evidence` | Recorded results only: local tests, fork rehearsal, Mainnet deployment checks and canary, hosting, CI; explicit BLOCKED / NOT_RUN records where something was not done |

## Key decisions

- **Static export with query-string routes** (`/order?id=1990:3`). This runs on Pages Free with no server runtime, and any new order is shareable immediately.
- **Derived status.** The contract computes status from flags and time instead of storing it, so states cannot contradict each other.
- **`evmVersion: shanghai`.** QIE Mainnet was probed and rejects Cancun opcodes (TSTORE/MCOPY) but accepts PUSH0.
- **Indexer sizing.** QIE rejects `eth_getLogs` spans over 10,000 blocks. The indexer uses a 2,000-block batch, halves the batch on errors, fetches at most 20 receipts per run (Workers Free allows 50 subrequests), commits events and cursor in one D1 batch, detects reorgs by checking the checkpoint block hash (rewinding 64 blocks if it changed), and reconciles touched orders against `getOrder`.
- **Metadata integrity.** The canonical JSON bytes are stored, keyed by `keccak256`. The browser re-hashes them, and a mismatch triggers a prominent warning. Nothing can rebind an order to a different hash.
- **Wallet auth.** Writes use EIP-4361 messages built server-side and re-derived on verification. Nonces are single-use, consumed atomically with `UPDATE … WHERE consumed_at IS NULL`, and bound to domain, URI, chain, action and subject.

- **Exposure caps.** `maxOrderDeposit` and `maxTotalLiabilities` are immutable constructor arguments (50 and 200 QUSDC on Mainnet). `joinOrder` refuses deposits that would exceed the total cap or arrive while the token balance is below `totalLiabilities`.
- **Merchant economics in the browser.** The pricing check (`packages/shared/src/economics.ts`) runs client-side; cost inputs are never stored or transmitted, and the contract does not depend on it.
- **Explicit transaction fields.** QIE's `eth_fillTransaction` mis-estimates gas, so release scripts set gas, gas price, nonce and chain themselves and replay each call at that gas limit before sending.

See `docs/architecture/CONTRACT.md` for contract bounds and money paths.
