# COTALLY

**Together, we buy better.** Merchant-committed collective purchasing on QIE: merchants publish volume-discount schedules that are checked for economic cliffs, buyers fund independently, and one immutable contract settles a single uniform price, the merchant's exact proceeds, each buyer's rebate and refunds when an order fails.

| | |
|---|---|
| Live app | https://cotally.pages.dev (QIE Mainnet) |
| Contract | [`0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca`](https://mainnet.qie.digital/address/0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca?tab=contract) on QIE Mainnet (chain 1990), source verified |
| Payment token | QUSDC [`0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5`](https://mainnet.qie.digital/address/0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5) (6 decimals) |
| API | https://cotally-api-mainnet.ayoolarachi.workers.dev/api/v1/health |
| Evaluating for QIE Hackathon 3.0? | Start with [JUDGE.md](JUDGE.md) |

## The problem

A merchant will sell cheaper if enough buyers commit together. Today that needs an organiser who collects everyone's money, checks whether the minimum was reached, recalculates the discount and refunds people by hand. Everyone has to trust the organiser.

There is a second, quieter problem. With one uniform price, each new discount tier reprices every unit already sold. A schedule of 100 → 90 at 5 units → 80 at 10 units looks generous, but nine buyers pay the merchant 810 and ten pay 800: the tenth buyer costs the merchant money. Merchants who notice this avoid offering volume discounts at all.

## What COTALLY does

**1. Pricing check before publishing (application level).** The offer wizard evaluates every possible group size from the minimum to the maximum with integer arithmetic and flags *economic cliffs*, where one more buyer lowers the merchant's total. With optional private cost estimates (fixed cost, cost per unit, profit floor, capacity) it also flags quantities below the merchant's profit floor. It then proposes the smallest correction: raising a tier price only as far as needed, raising the minimum, lowering the maximum to capacity, or dropping a tier that cannot work. It never changes the deposit price and never makes a discount deeper. Cost figures stay in the browser; they are not sent to the API or written on chain. The contract does not enforce profitability: it settles whatever terms the merchant signs. Code: [`packages/shared/src/economics.ts`](packages/shared/src/economics.ts).

**2. Immutable offer on QIE.** The merchant publishes a maximum (deposit) price, minimum and maximum units, up to eight tiers, a funding deadline, an acceptance deadline, a fixed payout address and the hash of the product description. Nobody can change these afterwards. The merchant can cancel only before the first deposit.

**3. Independent funding.** Buyers open a share link and deposit `deposit price × units` from their own wallets, approving the exact amount. Funding closes at the deadline or as soon as the order sells out.

**4. Deterministic settlement.** The final funded quantity selects one price for every unit. If the minimum is met, the merchant accepts within the window and receives exactly `units × clearing price`; each buyer claims `units × (deposit price − clearing price)`. If the minimum is missed or the merchant does not accept in time, each buyer is entitled to claim a full refund. No organiser, administrator, API or merchant can block a claim.

Acceptance is a payment event, not proof that anything was delivered.

## What is live

On 28 November 2026 the contract was deployed from commit `fbe2067`, checked through two independent RPC endpoints (token, caps, zero liabilities, runtime bytecode equal to the build) and fully source-verified on the QIE explorer. On 29 November a team-operated canary with real QUSDC passed: one accepted order with rebates, one failed-minimum refund and one failed-acceptance refund, 17 transactions, every balance reconciled ([evidence](evidence/mainnet/canary.json)). The canary used team wallets and is not customer activity; there are no external merchants or customers yet ([docs/TRACTION.md](docs/TRACTION.md)).

## Risks you should know

- **QUSDC issuer controls.** QUSDC is USDC bridged to QIE. Its verified source lets a `VAULT_ROLE` holder burn tokens from any address, including COTALLY's escrow. COTALLY cannot prevent that or restore burned tokens. A refund or rebate is an entitlement the contract will honour while it holds the tokens; after a burn, claims are paid in the order they arrive until the balance runs out. To limit the damage, the contract caps each order's potential deposits at **50 QUSDC** and all outstanding liabilities at **200 QUSDC**, and refuses new deposits while it holds less than it owes.
- **Delivery is off-chain.** A merchant can accept, withdraw and not deliver.
- **Shared capacity.** All open orders share the 200 QUSDC cap; when it is full, new deposits wait until earlier orders settle.
- **Review, not audit.** The contract had a limited, AI-assisted external review ([record](docs/security/EXTERNAL_REVIEW.md)). There has been no professional audit.

Details: [SECURITY.md](SECURITY.md), [docs/security/FINDINGS.md](docs/security/FINDINGS.md), [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).

## QIE integration

- **QIE Mainnet** (chain 1990) hosts the settlement contract, compiled for the Shanghai EVM because QIE rejects Cancun opcodes.
- **QUSDC** is the only payment token; its address, code and decimals are checked against the chain before checkout.
- **QIE Wallet** is supported through EIP-6963 discovery (`me.qiewallet`) with a `window.qie` fallback, alongside any injected EIP-1193 wallet.
- **QIE explorer** (Blockscout) hosts the verified source and every transaction link in the app.

## Architecture

```
Browser: Next.js static export on Cloudflare Pages
  ├─ wallet (EIP-1193 / EIP-6963, QIE Wallet) ── signs every state change ──► CotallyOrders on QIE ──► QUSDC
  ├─ viem public client ─► QIE RPC      authoritative: terms, status, positions, claims
  └─ fetch ─► Hono Worker /api/v1 ─► D1  descriptions, discovery, receipts, metrics (non-authoritative)
                   └─ cron indexer every 2 minutes ─► QIE RPC (bounded eth_getLogs)
```

The contract is the only authority over money. The API cannot spend, accept, reprice or block anything; order, receipt and claim pages fall back to direct chain reads when it is down. More in [ARCHITECTURE.md](ARCHITECTURE.md) and [docs/architecture/CONTRACT.md](docs/architecture/CONTRACT.md).

| Layer | Technology |
|---|---|
| Contract | Solidity 0.8.28 (Shanghai), Hardhat 3, OpenZeppelin 5.6 |
| Frontend | Next.js 16 static export, React 19, Tailwind 4, wagmi 3, viem |
| Backend | Hono on Cloudflare Workers, D1, cron indexer |
| Quality | Vitest, Playwright, Slither, Solhint, ESLint, GitHub Actions on Ubuntu, Windows and macOS |

| Path | Contents |
|---|---|
| `packages/contracts` | `CotallyOrders.sol`, tests (unit, boundary, adversarial, exposure caps, differential fuzz) |
| `packages/shared` | Pricing and economics engine, money arithmetic, offer schema and hash, auth messages |
| `packages/chain` | ABIs, QIE network definitions, deployment manifests |
| `apps/web` | The web app |
| `apps/api` | Worker API and indexer |
| `database/migrations` | D1 schema |
| `scripts` | Build, test, deploy, release-gate and canary tooling |
| `evidence` | Recorded test, deployment and Mainnet results |

## Getting started

Requires Node 22.13 or later (`.nvmrc` pins 22.23.1). Works on macOS, Linux and Windows. No accounts or keys are needed for local development.

```bash
npm ci
npm run build
npm run dev          # local chain, contracts, Worker + D1 and the web app at http://localhost:3000
```

```bash
npm run test:all     # build, typecheck, lint, contract tests, unit tests, local lifecycle, security checks, browser tests
```

| Command | Purpose |
|---|---|
| `npm run test:contracts` | Contract tests (`FUZZ_RUNS` / `FUZZ_STEPS` / `FUZZ_SEED` for longer fuzzing) |
| `npm run test:integration` | Full lifecycle on a local node with receipts and exact balance reconciliation |
| `npm run test:e2e` | Playwright against the local chain, Worker and static build |
| `npm run test:security` | Solhint, Slither (if installed; required in CI) and npm audit |
| `npm run rehearse:mainnet-fork` | Lifecycle on a local fork of QIE Mainnet with real QUSDC (needs Foundry's `anvil`) |
| `npm run prepare:mainnet` | Read-only Mainnet readiness check |
| `npm run preflight && npm run release:report` | Release gates from recorded evidence, rendered to `evidence/RELEASE_REPORT.md` |

Mainnet deployment, the canary and hosting are owner-run and gated by written authorisation; see [DEPLOYMENT.md](DEPLOYMENT.md).

## Documentation

[ARCHITECTURE.md](ARCHITECTURE.md) · [SECURITY.md](SECURITY.md) · [TESTING.md](TESTING.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [CHANGELOG.md](CHANGELOG.md) · [docs/PRODUCT.md](docs/PRODUCT.md) · [docs/ORIGINALITY.md](docs/ORIGINALITY.md) · [docs/TRACEABILITY.md](docs/TRACEABILITY.md)

## License

MIT
