# Product

**COTALLY: Together, we buy better.** Merchant-committed collective purchasing with sustainable volume pricing and deterministic settlement on QIE.

## Problem

A merchant will sell cheaper when enough buyers commit together. In practice someone has to collect everyone's money, track who bought what, decide whether the minimum was met, recompute the discount and refund people. That concentrates trust in one organiser and invites mistakes.

Uniform volume pricing also has a trap. When a new tier lowers the price, it lowers it for every unit already sold. Past some quantity, one more buyer leaves the merchant with less money. A merchant who has been burnt by this stops offering volume discounts.

## How it works

1. **Design the offer.** The merchant enters a maximum (deposit) price, minimum and maximum units and up to eight tiers. The pricing check evaluates every reachable quantity and proposes corrections (below).
2. **Publish.** The terms, a fixed payout address, funding and acceptance deadlines and the hash of the product description are written to the contract and can never change.
3. **Fund.** Buyers open the share link and deposit `deposit price × units` from their own wallets, approving the exact amount. Funding closes at the deadline or on sell-out.
4. **Settle.** The final quantity selects one price for everyone. If the minimum is met, the merchant accepts within the window and receives exactly `units × clearing price`; each buyer claims `units × (deposit price − clearing price)`.
5. **Fail safely.** If the minimum is missed or the merchant does not accept in time, each buyer is entitled to a full refund that no one can block (paid while the contract holds the tokens; see [SECURITY.md](../SECURITY.md)).

## Pricing check

The check runs in the merchant's browser on exact token base units. The contract does not enforce it.

**Revenue-preserving correction (no costs entered).** For a tier at quantity `t` replacing price `P`, revenue must not fall when the `t`-th unit arrives: `t × p ≥ (t − 1) × P`, so `p ≥ ⌈(t − 1) × P / t⌉`.

**Profit-preserving correction (private costs entered).** With fixed cost `F`, cost per unit `v` and profit floor `M`: profit must not fall at the threshold, `p ≥ ⌈((t − 1) × P + v) / t⌉`, and must reach the floor there, `p ≥ v + ⌈(F + M) / t⌉`. The minimum rises if the deposit price cannot cover costs at the minimum, and the maximum falls to the merchant's capacity. A tier that cannot satisfy these without matching the previous price is dropped. The deposit price never changes and no discount is made deeper.

| Example | Problem found | Correction |
|---|---|---|
| Illustrative, above the 50 QUSDC cap: 100 → 90 at 5 → 80 at 10, max 20 | 9 units earn 810, 10 earn 800 | Revenue only: 10-unit tier 80 → 81 |
| Same schedule, fixed cost 300, 20 per unit | Profit falls 330 → 300 at 10; 3 units lose 60 | Minimum 3 → 4; 10-unit tier 80 → 83 |
| Publishable within the cap: workshop, 10 seats, 5 QUSDC → 4.50 at 6 → 4.00 at 10 (potential deposits exactly 50) | 9 seats earn 40.50, 10 earn 40.00 | Revenue only: 10-seat tier 4.00 → 4.05 |
| Same workshop, fixed cost 10, 0.50 per seat, profit floor 5 | Profit falls 26.00 → 25.00 at 10 seats | 10-seat tier 4.00 → 4.10 |

All four rows were computed with the shipped engine. The first two are illustrations of the method; the live contract rejects any order whose `deposit price × maximum units` exceeds 50 QUSDC.

**Privacy.** Costs, profit floor and capacity live only in the page's memory. They are not stored, not sent to the API and not part of the offer hash or the on-chain terms.

## Who it is for first

| Persona | Outcome |
|---|---|
| Creator or community selling repeatable digital goods (workshop seats, licences, bundles) | A volume discount checked for backfiring before it goes live, exact payout, no manual reconciliation |
| Buyer | Knows the maximum spend up front; sees the next price step; claims a rebate or refund independently |
| Group organiser | One link; never holds anyone else's money |
| Reviewer or judge | Public receipt with chain, contract, hash, totals, clearing price and transaction links |

## Out of scope for now

Fiat, multiple tokens, delivery verification, disputes, fees, verified merchant identity, partial fulfilment. User stories are mapped to tests in [TRACEABILITY.md](TRACEABILITY.md).
