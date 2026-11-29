# COTALLY

**Together, we buy better.** Merchant-committed group purchasing with quantity-triggered uniform pricing and deterministic on-chain settlement on QIE.

> **Status (29 Nov 2026):** live on QIE Mainnet at `0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca` (source verified on mainnet.qie.digital) and hosted at https://cotally.pages.dev. A team-operated canary with real QUSDC passed (accepted order with rebates, failed-minimum and failed-acceptance refunds; `evidence/mainnet/canary.json`). Public checkout is open since 29 Nov, within the 50 / 200 QUSDC caps. Public Testnet was waived by the owner. A limited, AI-assisted external review signed off the contract; there has been no professional audit. One High finding is accepted and mitigated with exposure caps, not fixed (F-04, QUSDC burn authority). No external merchants or customers yet. Start with `JUDGE.md`.

## What it does

Before an offer is published, COTALLY checks every possible group size for an "economic cliff": a tier whose discount, applied to every unit already sold, leaves the merchant with less money when one more buyer joins. With optional private cost estimates it also flags quantities below the merchant's profit floor, then proposes the smallest price correction (`packages/shared/src/economics.ts`). These checks run in the app only; the contract settles whatever terms the merchant signs.

1. A merchant publishes an immutable offer: maximum unit price, minimum and maximum units, up to 8 volume tiers, funding and acceptance deadlines, a fixed payout address, and a hash of the product description.
2. Buyers deposit `max price × units` from their own wallets.
3. When funding closes (deadline or sell-out), the final quantity selects **one clearing price for everyone**.
4. The merchant accepts within the window and withdraws exactly `units × clearing price`. Each buyer withdraws their own **rebate**.
5. If the minimum is missed or the merchant doesn't accept in time, **every buyer can claim a full refund**. No admin, server or merchant can block it.

**How this differs from bill splitting or payment links:** deposits are quantity commitments rather than amounts; a published tier schedule rather than a negotiated price decides the outcome; and the contract enforces each buyer's rebate and refund. See [`docs/ORIGINALITY.md`](docs/ORIGINALITY.md), which also states what is *not* unique.

**Limits:** acceptance is not proof of delivery. QUSDC is USDC bridged to QIE (not Circle-issued native USDC) and has issuer controls. See [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).

## QIE integration

| Network | Chain ID | RPC | Explorer | Payment token |
|---|---|---|---|---|
| QIE Testnet | 1983 | `https://rpc1testnet.qie.digital/` | testnet.qie.digital | MockQUSDC (test only) |
| QIE Mainnet | 1990 | `https://rpc1mainnet.qie.digital/` | mainnet.qie.digital | QUSDC `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5` (6 decimals, verified read-only) |

- **Wallets:** injected EIP-1193 with EIP-6963 discovery. QIE Wallet (`me.qiewallet`, `window.qie`) is supported, with add-network handling for its hidden Testnet. No WalletConnect or hosted SDK.
- **Contracts:** compiled for `shanghai`. QIE Mainnet rejects Cancun opcodes (probe evidence in `evidence/local/qie-rpc-probe.json`).

## Stack

| Layer | Technology |
|---|---|
| Contracts | Solidity 0.8.28, Hardhat 3, OpenZeppelin 5.6 |
| Frontend | Next.js 16 App Router (static export), React 19, Tailwind 4, shadcn-style Radix components, wagmi 3, viem, TanStack Query, React Hook Form, Zod, Zustand |
| Backend | Hono on Cloudflare Workers, D1, cron indexer |
| Testing and CI | Vitest, Playwright, Slither, Solhint, ESLint, GitHub Actions (macOS, Windows, Ubuntu) |

Everything is npm workspaces with cross-platform Node scripts and targets $0/month on Cloudflare Free.

## Quick start (macOS, Linux or Windows; Node ≥ 22.13)

```bash
npm ci
npm run build
npm run dev            # local chain + contracts + Worker/D1 + web at http://localhost:3000
```

```bash
npm run test:all       # build, typecheck, lint, contract tests, unit, local lifecycle, security, e2e
```

## Commands

| Command | Purpose |
|---|---|
| `setup:check` / `setup:env` | Readiness report (no secrets printed) / copy env templates safely |
| `dev` | Full local stack |
| `build` / `lint` / `typecheck` / `test` | Standard checks across all workspaces |
| `test:contracts` | Hardhat unit, boundary, adversarial and differential-fuzz tests (`FUZZ_RUNS`, `FUZZ_STEPS`) |
| `test:integration` | Isolated local node, full lifecycle with receipts and balance reconciliation |
| `test:e2e` | Playwright against local EVM, Worker/D1 and static export |
| `test:security` | Solhint, Slither (if installed; required in CI) and npm audit triage |
| `test:coverage` | Solidity coverage |
| `deploy:testnet` / `verify:testnet` / `smoke:testnet` | Testnet deploy, explorer verification, live lifecycle |
| `deploy:api` / `deploy:pages` | Cloudflare deploys (need credentials) |
| `prepare:mainnet` | Read-only Mainnet preflight |
| `deploy:mainnet` | Dry run by default; broadcast needs explicit authorisation (see DEPLOYMENT.md) |
| `preflight` / `release:report` | Evidence-based gate status, rendered to `evidence/RELEASE_REPORT.md` |

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md)
- [SECURITY.md](SECURITY.md)
- [TESTING.md](TESTING.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)
- [docs/PRODUCT.md](docs/PRODUCT.md)
- [docs/TRACEABILITY.md](docs/TRACEABILITY.md)
- [docs/TRACTION.md](docs/TRACTION.md)
- [docs/security/FINDINGS.md](docs/security/FINDINGS.md)
- [docs/submission/](docs/submission/)
- Specification inputs: [COTALLY_SPEC_PACK/](COTALLY_SPEC_PACK/)

## Deployments and links

| Item | Status |
|---|---|
| Testnet contract | not deployed (`packages/chain/deployments/testnet.json`) |
| Mainnet contract | not deployed |
| Live app | not deployed |

These are filled in only by the deploy scripts after receipt verification.

## Inspecting evidence

`evidence/` holds only real outputs: local test results, lifecycle receipts on the local chain, fuzz logs, the QIE probe, security results, and explicit `BLOCKED` records for Testnet, Cloudflare and Mainnet, with resume commands (`evidence/blockers.json`).

## License

MIT
