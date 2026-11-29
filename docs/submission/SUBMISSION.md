# QIE Hackathon 3.0 submission draft. Do not submit until gates pass.

> The organisers state "Mainnet only" and ask for the GitHub repository, live demo URL, deployed contract address and track (hackathon.qie.digital, checked 27 Nov 2026). On 28 November COTALLY was deployed on QIE Mainnet, its source verified and the app hosted at https://cotally.pages.dev. On 29 November a team-operated canary with real QUSDC passed (17 transactions: accepted order with rebates, failed-minimum and failed-acceptance refunds, all balances reconciled). Public checkout stays view-only until the owner approves it. Fill in the table below only from `packages/chain/deployments/mainnet.json` and real URLs. A human team member must review, own and submit this; it is not submitted automatically.

## Submission fields (per the site's Builder Quickstart)

| Field | Value |
|---|---|
| Track | Commerce & Real World |
| GitHub repository | https://github.com/lolaaa00/cotally (private; the owner decides when to make it public for judges) |
| Live demo URL | https://cotally.pages.dev (QIE Mainnet only; checkout is view-only until the own-funds canary passes and the owner approves public checkout) |
| Deployed contract address (QIE Mainnet 1990) | `0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca` (source verified: https://mainnet.qie.digital/address/0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca?tab=contract; deployment tx `0x07f415c0ff82b023fc947281d9b7003ccfcb8b730f6e3f2724f781b6a0a7340f`, block 12238485) |
| Deadline | 23:59 CET, 30 November 2026 |

## Title
COTALLY: Together, we buy better.

## One-liner
COTALLY turns individual demand into commercially sustainable collective discounts: merchants design a discount schedule that Cotally checks for economic cliffs, commit it immutably on QIE, and buyers unlock one uniform price with exact proceeds, individual rebates and refunds when an order fails.

## Description
Uniform-price group discounts hide a trap: each new tier reprices every unit already sold, so one more buyer can leave the merchant with less money (100 → 90 at 5 units → 80 at 10 units means nine buyers pay 810 and ten pay 800). Before an offer is published, Cotally evaluates every possible group size against the merchant's private cost estimates, flags cliffs and loss-making quantities, and proposes the smallest price correction. It never changes the deposit price or deepens a discount, and the check runs in the app, not the contract.

Group buys usually depend on one person collecting money, tracking who owes what and fixing the discount afterwards. COTALLY replaces that organiser with a single immutable contract on QIE.

A merchant publishes binding terms: a maximum unit price, minimum and maximum quantity, up to eight volume tiers, a funding deadline, an acceptance deadline and a fixed payout address. A hash of the product description is committed with them. Buyers deposit the maximum price for the units they want.

When funding closes, either at the deadline or on sell-out, the final quantity picks one clearing price for everyone. The merchant must accept within the window and then withdraws exactly `units × price`. Each buyer withdraws their own rebate. If the minimum is missed or the merchant does not accept in time, every buyer can claim a full refund. No admin, server or merchant can stop that.

**How it is checked**

- 53 contract tests, including boundary, adversarial-token and exposure-cap cases.
- The pricing engine has unit tests and a 400-case randomised property test that checks every suggested schedule is contract-valid, cliff-free and above the profit floor at every quantity.
- A local Mainnet-fork rehearsal with real QUSDC (29 checks), including a real vault-role burn of the escrow and the contract then refusing new deposits.
- An independent TypeScript reference model drives 7,200 randomised actions with conservation invariants checked after each one.
- 100% line coverage of the financial contract; Slither clean of High/Medium.
- 13 browser tests against a real local EVM, Worker and static export.
- Public receipts let anyone re-check the arithmetic.

**What it does not do**

COTALLY does not guarantee delivery: acceptance is a financial event only. QUSDC's vault role can burn tokens from any address, including COTALLY's escrow. The contract caps exposure per order and in total and refuses new deposits during a shortfall, but cannot restore burned tokens. There has been no independent security audit.

## QIE integration (only what exists)
- Contract targets QIE (Shanghai EVM, verified by probing Mainnet opcodes).
- Payment token is the official QUSDC address on Mainnet, with decimals and code verified by read-only calls. MockQUSDC is used on Testnet.
- QIE Wallet is supported through EIP-6963 (`me.qiewallet`), with a `window.qie` fallback and add-network handling for QIE Mainnet.
- Links go to the QIE explorer (Blockscout), with a standard-JSON verification script.
- Not integrated: QIEDEX and QIE ID (investigated as optional; deferred so they do not delay the Mainnet release).

## Originality
See `docs/ORIGINALITY.md`. Qantara (QIE) already offers collective invoices and escrow. COTALLY's contribution is the narrower combination of quantity-triggered uniform pricing, exact per-buyer rebates and refunds, and anti-gaming close rules. We make no "first" claims.

## Team contribution statement
_To be written by the human team: who reviewed which components, what was changed after review, and how the code was tested and understood. The organisers prohibit projects with minimal developer contribution._
