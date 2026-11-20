# Product

**COTALLY — Buy together. Unlock better prices.** Primary track: Commerce & Real World.

## Problem
A merchant will sell cheaper when enough buyers commit together. In practice someone must collect everyone's money, track who bought what, decide whether the minimum was met, recompute the discount and refund people. That concentrates trust in one organiser and produces errors.

## What COTALLY does
1. The merchant publishes an offer with a maximum unit price, minimum and maximum units, up to 8 discount tiers, a funding deadline, an acceptance deadline and a fixed payout address. A hash of the product description is committed on-chain. All of these terms are immutable.
2. Buyers open the share link and deposit `max price × units` from their own wallets.
3. Funding closes at the deadline, or immediately on sell-out. The final quantity selects one uniform price.
4. If the minimum is met, the merchant accepts within the window and withdraws exactly `units × clearing price`. Each buyer withdraws their own rebate.
5. If the minimum is missed or the merchant does not accept in time, every buyer withdraws a full refund. No permission is needed from anyone.

## Personas
| Persona | Outcome |
|---|---|
| Crypto-native merchant selling repeatable digital goods (workshop seats, licences, bundles) | Credible discount offer with an exact payout and no manual reconciliation |
| Group organiser | One link; never holds anyone else's money |
| Buyer | Knows the maximum spend up front; claims a rebate or refund independently |
| Reviewer | Public receipt with chain, contract, hash, totals, clearing price and tx links |

## Out of scope (v1)
Fiat, multiple tokens, delivery verification, disputes, fees, identity verification, partial fulfilment.

## User stories
US-01…US-14 from `COTALLY_SPEC_PACK/01_PRD.md` are mapped to tests and evidence in `docs/TRACEABILITY.md`.
