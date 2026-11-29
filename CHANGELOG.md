# Changelog

Notable changes. Dates are UTC. The full history is in git.

## 2026-11-29: Mainnet canary, public checkout

- Team-operated Mainnet canary with real QUSDC passed: accepted order with rebates, failed-minimum and failed-acceptance refunds, 17 transactions, exact reconciliation (`evidence/mainnet/canary.json`).
- Canary wallet funding script (`npm run canary:fund`). The first funding transaction ran out of gas because QIE's `eth_fillTransaction` under-estimated it; release scripts now estimate with `eth_estimateGas` and replay each call at its exact gas limit before sending.
- Public checkout enabled after the owner's written approval of the remaining risks (`docs/decisions/public-checkout.json`).
- Release report treats the owner-waived Testnet gate as waived rather than blocking; status `SUBMISSION_READY`.
- External reviewer posted a public follow-up on the reviewed commit; review record at `docs/security/EXTERNAL_REVIEW.md`.
- Repository made public; internal build notes moved out of the tree.

## 2026-11-28: QIE Mainnet release

- Contract deployed to QIE Mainnet at `0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca` from commit `fbe2067`, checked through two independent RPCs and source-verified on the QIE explorer.
- Contract: immutable exposure caps (50 QUSDC per order, 200 QUSDC outstanding) and refusal of new deposits while the contract holds less than it owes; `solvency()` view. App shows contract backing and disables checkout during a deficit.
- Release gates read recorded decisions: external review sign-off (bound to contract source, compiler config and lockfile), owner-approved caps, Testnet waiver. Deployment compares the live bytecode with the build.
- Hosting on Cloudflare: Pages at https://cotally.pages.dev, Worker API with D1 and a 2-minute indexer. Production builds are Mainnet-only and never pick up local configuration.

## 2026-11-27: Merchant pricing check

- Offer wizard checks every possible group size for economic cliffs and, with private cost estimates, for quantities below a profit floor, and proposes the smallest correction (`packages/shared/src/economics.ts`).
- Price ladder on the order page shows funded quantity, current price and the next tier, and previews the buyer's own units.

## 2026-11-23 to 2026-11-24: Release preparation

- Mainnet-fork rehearsal with real QUSDC replaced public Testnet, which the owner waived while the faucet was offline.
- QUSDC burn risk (F-04) demonstrated on the fork and accepted by the owner; Mainnet checkout warns buyers.
- GitHub Actions on Ubuntu, Windows and macOS; mobile overflow found by CI fixed.

## 2026-11-20: First complete build

- `CotallyOrders` contract with tests (unit, boundary, adversarial, differential fuzz), shared and chain packages.
- Hono Worker API, D1 schema and bounded indexer; Next.js static frontend; Playwright end-to-end tests; release tooling.
