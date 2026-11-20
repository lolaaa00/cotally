# Product Requirements Document (PRD)

**Product:** COTALLY | **Version:** 1.0 | **Owner:** COTALLY team | **Status:** Implementation baseline | **Date:** 18 November 2026

## 1. Product thesis

A merchant with repeatable inventory or digital capacity commits to a published quantity-discount offer. Independent buyers reserve quantities by depositing the maximum unit price on QIE. Once funding closes, one uniform final price is calculated for all buyers; the merchant accepts eligible orders and claims proceeds, while buyers separately claim rebates. Unsuccessful or unaccepted orders release full refunds to buyers. This replaces informal group collection and manual discount settlement with deterministic on-chain accounting.

**Not:** a generic invoice splitter, a fiat marketplace, a delivery-guarantee product, collateral insurance, a credit product or an investment vehicle.

## 2. Target users and needs

| Persona | Current pain | Successful outcome |
|---|---|---|
| Small crypto-native merchant | Coordination of multiple buyers and quantity discounts | Publish a credible offer, accept qualifying order, receive exact proceeds |
| Group organiser | Tracking participants and money manually | Share one URL, monitor units, avoid holding others' money |
| Buyer | Paying an individual organiser without transparent terms | See exact maximum commitment, final price, claim refund/rebate independently |
| Reviewer/auditor | Payment claims without traceable evidence | Verify contract, terms, transactions, claims and arithmetic |

### Initial commercial segment

Limit initial pilots to a few crypto-native merchants with clearly specified, repeatable digital workshops, digital products or licence seats. The app should not claim to verify delivery; merchants must separately explain their fulfilment process.

## 3. Objectives and measures

**P0 outcomes:** All core money transitions are implemented and locally tested; a merchant creates an immutable offer; buyers fund units; a qualifying order can be accepted; the merchant can claim proceeds; buyers can claim rebates; failed offers permit full refunds; public receipts can be independently checked; no unauthorised payment authority exists outside the contract.

**Evidence metrics:** valid on-chain orders created, distinct contributing addresses, units committed, accepted orders, merchant proceeds actually claimed, rebates/refunds actually claimed, full lifecycle pass/fail rates, verified deployments, latency and RPC/indexer health. Label Testnet separate from Mainnet. Never present a metric target as actual traction.

**Initial targets (aspirational):** 2–3 genuine pilot merchants, 2 genuine funded orders and 8–15 independent buyer wallets. These figures are targets, not existing users or guaranteed achievement.

## 4. In scope (must work, P0)

1. Merchant wallet connect, network gating and fixed offer creation with on-chain offer hash.
2. Validated quantity-tier builder and transparent buyer deposits in six-decimal token units.
3. Shareable offer link with deterministic live price/progress and wallet allowance handling.
4. Order close rules, merchant acceptance and pull-based proceeds.
5. Individually withdrawable rebates on accepted orders; full refunds on failed or unaccepted orders.
6. Buyer and merchant dashboards, read-only order views and independently verifiable receipts.
7. Metadata integrity verification with a readable warning when unauthenticated or missing.
8. Bounded API, D1 metadata, reliable indexer with read-through direct-chain fallback.
9. Local and on-Testnet integration proof; Mainnet deployment tooling and canary gate.
10. Honest documentation, source code, CI, security checks, release report and QIE submission material.

## 5. Out of scope for v1

Fiat checkout, cross-chain swaps, multiple payment assets per offer, escrow dispute adjudication, delivery oracle, shipping integrations, DAO governance, referral rewards, tokens, AI shopping agents, partial fulfilment, instalments, subscriptions, platform-fee distribution, merchant inventory guarantees, fulfilment insurance and identity verification claims. No paid SDK is required.

## 6. User stories and success criteria

| ID | Priority | Story | Acceptance |
|---|---|---|---|
| US-01 | P0 | Merchant creates a discount offer | Validated on-chain order ID from successful receipt; immutable terms and metadata hash |
| US-02 | P0 | Buyer sees an understandable checkout | Merchant, quantities, thresholds, max deposit, provisional prices, token, deadlines, risks shown |
| US-03 | P0 | Buyer commits a quantity | Exact token approval and `joinOrder` confirmed; on-chain balances and position match |
| US-04 | P0 | Group qualifies for discount | Correct uniform tier chosen after funding closes, with deterministic arithmetic |
| US-05 | P0 | Merchant accepts | Only authorised merchant, after close, before deadline, when minimum met |
| US-06 | P0 | Merchant claims proceeds | Exactly totalUnits × clearingPrice once, without blocking buyer rebates |
| US-07 | P0 | Buyer claims rebate | Exactly quantity × (basePrice − clearingPrice), once per buyer |
| US-08 | P0 | Buyer recovers failed order | Full deposit independently claimable after failure, no merchant withdrawal |
| US-09 | P0 | User encounters wrong chain or error | Explicit network correction, clear errors, no false success |
| US-10 | P0 | Reviewer checks a receipt | Chain/address/order/offer hash/financial state/explorer evidence reproducible |
| US-11 | P0 | Indexer/API unavailable | Buyer still reads position and claims directly through wallet and contract |
| US-12 | P0 | First-time merchant reads risks | Disclosure that payment rules do not guarantee delivery or verify identity |
| US-13 | P1 | User searches active offers | Paginated index of verifiably created offers, with freshness markers |
| US-14 | P1 | Merchant updates public profile | Wallet signature with nonce, bounded fields, no impact on settlement |

## 7. Offer creation requirements

Fields: merchant (connected signer), payout wallet (nonzero), token (fixed configured token), title/description, product type, metadata hash, positive base price, minimum units, maximum units, ordered discount tiers, funding deadline and later acceptance deadline. Display a clear review screen that distinguishes committed immutable rules from off-chain descriptive metadata. Successful creation displays explorer link and share URL. Failed creation may be retried but must not fabricate an order ID.

Product metadata is visible to users, but the contract can only prove it was committed by hash. Do not show merchant profile labels as third-party-verification badges.

## 8. Buyer checkout and price semantics

A buyer selects an integer number of units up to available capacity. Their deposit is **base price × units**. The current discounted price displayed before the funding close is provisional, because more buyers may join. It cannot worsen beyond base price and cannot change after acceptance. Buyer pays only through a wallet-signed transaction and sees independent approval and contribution receipt statuses.

The user must be told: QUSDC is bridged token exposure; native QIE is needed for gas; the order may fail; refunds/rebates require additional on-chain claims and gas; acceptance does not prove delivery.

## 9. Lifecycle UX and messages

- **Open:** Fundable. Show remaining capacity and live deadlines.
- **Awaiting merchant acceptance:** Funding closed with minimum reached; joining is disabled. Show price tier and acceptance deadline.
- **Accepted:** Money entitlement finalised. Show merchant claim, buyer rebate and delivery disclaimer.
- **Failed minimum:** Show why it failed and full refunds.
- **Failed acceptance:** Show merchant missed deadline and full refunds.
- **Cancelled (no contributions):** No funds were collected; no refunds owed.

Use independently computed contract status, not a mutable database column, for money operations.

## 10. Reporting and privacy

Show truthful on-chain metrics, clearly distinguishing created, funded, accepted, claimed and verified-delivered (the last only if separately established by external evidence). Public wallets are pseudonymous, not private. No delivery addresses or identity documents are required for the first release. Sensitive data must not be put in contract events.

## 11. Product acceptance

P0 is not complete until each US-01 through US-12 has a test, manual verification or exact external blocker in the traceability report. At least three full life-cycle paths must be demonstrated with actual Testnet receipts once a funded authorised test wallet is available. Mainnet publication remains a distinct gate; never describe local mock success as Mainnet production success.

## 12. Business limitations and risks

QIE wallet/user acquisition and usable QUSDC liquidity are unproven. A technically functioning application may still have no independent merchant demand. The product cannot ensure that a merchant delivers after receiving the proceeds. Product messaging must not imply buyer protection beyond explicitly coded deposit, price, rebate and refund rules. Escalate local regulatory and consumer-law questions before a broad launch.
