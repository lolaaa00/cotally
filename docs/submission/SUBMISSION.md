# QIE Hackathon 3.0 submission

Prepared for the team to review and submit at https://hackathon.qie.digital/. It is not submitted automatically. The team contribution statement at the end must be written by the team.

## Fields

| Field | Value |
|---|---|
| Project | COTALLY |
| Track | Commerce & Real World |
| Live app | https://cotally.pages.dev |
| GitHub repository | https://github.com/lolaaa00/cotally (public, MIT) |
| Mainnet contract (chain 1990) | `0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca` |
| Verified source | https://mainnet.qie.digital/address/0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca?tab=contract |
| Deployment transaction | `0x07f415c0ff82b023fc947281d9b7003ccfcb8b730f6e3f2724f781b6a0a7340f` (block 12238485) |
| Demo video | _to be added by the team_ |
| Deadline | 23:59 CET, 30 November 2026 |

## One line

COTALLY is merchant-committed collective purchasing on QIE: merchants publish volume discounts with a pricing check that warns them wherever one more buyer would cost them money, buyers fund independently, and a single immutable contract settles one uniform price with exact proceeds, rebates and refunds.

## Problem

Merchants will sell cheaper when enough buyers commit, but group buying today depends on an organiser who collects money, checks the minimum, recalculates the price and refunds people by hand, and everyone has to trust that person. Uniform volume pricing also hides a trap: each new tier reprices every unit already sold, so a generous-looking schedule (100 → 90 at 5 → 80 at 10) means nine buyers pay 810 and ten pay 800. Merchants who notice this stop offering volume discounts.

## Solution

1. **Pricing check.** Before publishing, the offer wizard evaluates every possible group size with exact integer arithmetic, flags points where one more buyer lowers revenue or profit (using the merchant's private cost estimates, which never leave the browser), and proposes the smallest correction, such as 80 → 81 above. It never changes the deposit price or deepens a discount.
2. **Immutable offer.** Prices, tiers, deadlines, payout address and the product-description hash are committed to a contract on QIE Mainnet and cannot change.
3. **Independent funding.** Buyers deposit the maximum price from their own wallets with exact approvals; funding closes at the deadline or on sell-out.
4. **Deterministic settlement.** The final quantity sets one price for everyone. The merchant accepts within a window and receives exactly `units × price`; each buyer claims their rebate. If the minimum is missed or the merchant does not accept in time, each buyer claims a refund that nobody can block.

## Technical architecture

- **Contract:** `CotallyOrders`, Solidity 0.8.28 for the Shanghai EVM. No owner, upgrade, pause, sweep or fee. Immutable exposure caps (50 QUSDC per order, 200 QUSDC outstanding) and refusal of new deposits while the contract holds less than it owes.
- **Web app:** Next.js static export on Cloudflare Pages with wagmi and viem; every financial view reads the contract directly; transactions are simulated before signing and shown as successful only after a receipt.
- **API and indexer:** Hono on Cloudflare Workers with D1, holding product descriptions (bound to their on-chain hash), discovery, receipts and metrics. It has no keys and no authority over money; the app works without it.
- **Pricing engine:** `packages/shared/src/economics.ts`, bigint-only, with a randomised property test checking that every suggested schedule is contract-valid, cliff-free and above the floor.

## What is new

Escrow, deadline refunds and group discounts exist elsewhere, including on QIE (for example Qantara's collective invoices and escrow). COTALLY's contribution is narrower and concrete:

- a merchant-side check that warns, before an offer is published, wherever uniform volume pricing would cost the merchant money, and suggests the smallest fix (advisory; the contract does not enforce it);
- quantity commitments rather than amount contributions, settled at one uniform clearing price from an immutable on-chain tier schedule;
- exact per-buyer rebates and permissionless refunds, with conservation `deposits = merchant proceeds + rebates` checked on every public receipt;
- on-chain exposure caps and insolvency refusal as a response to the payment token's issuer controls.

## QIE ecosystem use

QIE Mainnet hosts the settlement contract; QUSDC is the only payment token, checked by address, code and decimals; QIE Wallet is supported through EIP-6963 (`me.qiewallet`) with a `window.qie` fallback; the QIE explorer hosts the verified source and every transaction link. QIE ID and QIEDEX are not integrated yet.

## Commercial applicability

The first users are creators and communities that sell repeatable digital goods to their own audience: workshop seats, course cohorts, software licences, resource bundles. They gain a volume discount that is checked for backfiring before it goes live and settlement without spreadsheets; buyers gain a known maximum price, a visible path to a lower one and a refund that does not depend on the seller. Later: recurring procurement for small teams and pricing tooling for merchants. The current contract charges no fee; a merchant subscription for pricing and analytics tools is a hypothesis to test, not revenue.

## Evidence

- Mainnet canary with real QUSDC, 29 November 2026, from team wallets (not customers): accepted order [#3](https://cotally.pages.dev/order?id=1990:3) with merchant proceeds 0.016 and two 0.002 rebates; failed-minimum order [#1](https://cotally.pages.dev/order?id=1990:1) and failed-acceptance order [#2](https://cotally.pages.dev/order?id=1990:2), each refunded 0.01. 17/17 transactions succeeded and every balance reconciled (`evidence/mainnet/canary.json`).
- Deployment checked through two independent RPCs, including that the live bytecode equals the reviewed build; source fully verified on the explorer.
- 53 contract tests, 55 unit tests, 27 lifecycle checks, 13 browser tests, Slither and Solhint, a 30-check Mainnet-fork rehearsal with a real QUSDC burn, and green GitHub Actions on Ubuntu, Windows and macOS.
- Limited, AI-assisted external security review with a public sign-off by `ometere123` on the reviewed commit (`docs/security/EXTERNAL_REVIEW.md`).

Traction: no external merchants or customers yet. The only Mainnet activity is the team canary.

## Limitations

No professional audit. QUSDC's vault role can burn tokens from any address including COTALLY's escrow; the caps limit the loss and new deposits stop, but refunds and rebates are paid only while the contract holds the tokens. Acceptance does not prove delivery. All orders share the 200 QUSDC cap, and unclaimed buyer rebates and refunds keep counting toward it until claimed (F-14). Real QIE Wallet behaviour has not been tested yet: the automated browser tests use an injected test wallet, and the manual check with the real extension is pending. Public Testnet was skipped by the owner's decision in favour of a Mainnet-fork rehearsal.

## Roadmap

In short: complete the manual QIE Wallet check and run the first public offer with a real creator; interview merchants about pricing; add QIE ID for verified merchant identity; commission a professional audit before raising the caps; then explore delivery-linked settlement and recurring orders.

## Team contribution statement

_To be written by the team. The organisers disqualify "AI-generated projects with minimal developer contribution", so describe your own work truthfully and disclose AI assistance._
