# Changelog

Notable changes. Dates are UTC. The full history is in git.

## Unreleased (committed locally 30 Nov to 1 Dec 2026; not yet deployed)

The contract, its address, the payment token, the caps and all pricing and settlement logic are unchanged. These are web, API and tooling changes.

- **Marketplace colour.** Explore and the home "Live offers" band keep a warm ivory canvas in both themes (`.surface-ivory`). The dark theme moves from brown to aubergine, matching the night sections; text contrast 15.8:1, muted text 9.0:1.
- **Offer cards state the real outcome.** Joinable offers are listed first. Cards show the lowest price while open, the price if accepted, the final price once accepted (same tier rule as the contract), "Not charged" for failed orders, and never say a sold-out order is still funding. Merchant names appear only from hash-verified descriptions.
- **Order page and checkout.** Failed orders are never shown with a current or provisional price. Checkout states what happens if the order fails, with the real minimum and both deadlines. The acceptance deadline is shown as a date while awaiting the merchant.
- **Dashboard.** Verified titles, "Not charged" for failed orders, merchant rows for failed orders, labelled columns.
- **Status page.** Live capacity: owed across all orders, the 200 QUSDC cap and the room left, contract holdings and backing.
- **Help and terms** explain the 50 and 200 QUSDC caps, shared capacity and unclaimed entitlements (F-12, F-14).
- **Accessibility and layout.** Zero axe violations (WCAG 2.0 to 2.2 A/AA) on every route in both themes; valid description lists; readable token symbols on primary buttons; wallet button name; header fits from 375 to 1440 px (it overflowed tablets by 157 px).
- **Resilience.** Content is visible without JavaScript; above-the-fold text reveals on load; the theme follows system changes live.
- **API.** `GET /merchants/:wallet` answers `200 { data: null }` when there is no profile instead of 404.
- **Deployment.** The production CSP lists exact RPC and API origins (`scripts/lib/csp.mjs`) instead of `*.qie.digital` and `*.workers.dev`.
- **Copy.** No em dashes in the UI; accurate pricing-check and release-gate wording; privacy note on merchant images; data-source messages in plain language.
- **No layout shift.** Order and receipt pages wait briefly for the description (at most 1.5 s, so a slow API never hides the on-chain terms) behind full-height skeletons; the header keeps its width during hydration. Measured cumulative layout shift on the local build: order 0.228 / 0.551 and receipt 0.058 / 0.286 (375 / 1440 px) down to 0 at both widths.
- **Faster hero.** Above-the-fold hero reveals run as CSS animations from first paint instead of waiting for hydration; headline fully visible in about 1.5 to 2 s instead of 3 to 5 s (local build, 4x CPU throttling).
- **Transaction guidance.** Checkout shows the two wallet confirmations as steps; after a deposit the buyer sees what happens next with the order's real deadlines; the dashboard totals what can be claimed; keyboard focus moves to Deposit once approval lands.
- **Wallet guidance.** Phones without a wallet are told to use a wallet app's built-in browser (no WalletConnect yet); the Testnet tip appears only on builds with Testnet.
- **Dashboard redesign.** Summary tiles (orders joined, held in open orders, offers created, proceeds to withdraw); each order is a card with its funding bar and minimum, price, status-aware deadline and one primary action (Claim, View order, Review and accept, Withdraw proceeds).
- **Checkout refinement.** Action buttons stacked so they never overflow the side column; disabled primary buttons are a muted pill instead of faded citrus; balances and contract details grouped under "Before you sign".
- **Marketplace plates.** Orders without a verified description show a seat ring of their funded units instead of a bare number.
- **Merchant presentation.** "Sold by" under the order title (hash-verified merchant name, labelled as given by the merchant, or the short merchant wallet).
- **Home.** Network and token diagnostics moved to the status page.
- **Claims.** Keyboard focus moves to the confirmation after a rebate or refund claim.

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
