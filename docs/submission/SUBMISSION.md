# QIE Hackathon 3.0 submission draft. Do not submit until gates pass.

> The organisers state "Mainnet only" (hackathon.qie.digital, checked 20 Nov 2026). As of this draft COTALLY has **no** Testnet or Mainnet deployment, so it does not yet meet that requirement. Fill in the table below only from `packages/chain/deployments/mainnet.json` and real URLs. A human team member must review, own and submit this; it is not submitted automatically.

## Submission fields (per the site's Builder Quickstart)

| Field | Value |
|---|---|
| Track | Commerce & Real World |
| GitHub repository | _to add after push_ |
| Live demo URL | _BLOCKED: Cloudflare not deployed_ |
| Deployed contract address (QIE Mainnet 1990) | _BLOCKED: not deployed; requires explicit authorisation_ |
| Deadline | 23:59 CET, 30 November 2026 |

## Title
COTALLY: Buy together. Unlock better prices.

## One-liner
Merchant-committed group purchasing on QIE. Buyers fund quantities, an immutable tier schedule sets one shared final unit price, and the contract pays the merchant's exact proceeds while every buyer claims their own rebate or a full refund.

## Description
Group buys usually depend on one person collecting money, tracking who owes what and fixing the discount afterwards. COTALLY replaces that organiser with a single immutable contract on QIE.

A merchant publishes binding terms: a maximum unit price, minimum and maximum quantity, up to eight volume tiers, a funding deadline, an acceptance deadline and a fixed payout address. A hash of the product description is committed with them. Buyers deposit the maximum price for the units they want.

When funding closes, either at the deadline or on sell-out, the final quantity picks one clearing price for everyone. The merchant must accept within the window and then withdraws exactly `units × price`. Each buyer withdraws their own rebate. If the minimum is missed or the merchant does not accept in time, every buyer can claim a full refund. No admin, server or merchant can stop that.

**How it is checked**

- 48 contract tests, including boundary and adversarial-token cases.
- An independent TypeScript reference model drives 7,200 randomised actions with conservation invariants checked after each one.
- 100% line coverage of the financial contract; Slither clean of High/Medium.
- 13 browser tests against a real local EVM, Worker and static export.
- Public receipts let anyone re-check the arithmetic.

**What it does not do**

COTALLY does not guarantee delivery: acceptance is a financial event only. QUSDC is bridged USDC with issuer controls. There has been no independent audit yet.

## QIE integration (only what exists)
- Contract targets QIE (Shanghai EVM, verified by probing Mainnet opcodes).
- Payment token is the official QUSDC address on Mainnet, with decimals and code verified by read-only calls. MockQUSDC is used on Testnet.
- QIE Wallet is supported through EIP-6963 (`me.qiewallet`), with a `window.qie` fallback and add-network handling for the hidden Testnet.
- Links go to the QIE explorer (Blockscout), with a standard-JSON verification script.
- Not integrated: QIEDEX and QIE ID.

## Originality
See `docs/ORIGINALITY.md`. Qantara (QIE) already offers collective invoices and escrow. COTALLY's contribution is the narrower combination of quantity-triggered uniform pricing, exact per-buyer rebates and refunds, and anti-gaming close rules. We make no "first" claims.

## Team contribution statement
_To be written by the human team: who reviewed which components, what was changed after review, and how the code was tested and understood. The organisers prohibit projects with minimal developer contribution._
