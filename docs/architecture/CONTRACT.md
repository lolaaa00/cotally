# CotallyOrders contract design

One immutable contract per network, with one immutable payment token. There is no owner, no proxy and no fee.

## Bounds and why

| Constant | Value | Rationale | Test |
|---|---|---|---|
| `MAX_TIERS` | 8 | Bounds the gas of the price loop. Eight tiers is enough for any realistic schedule. | CT-003 (9 rejected, 8 accepted) |
| `MAX_UNITS` | 10,000 | Keeps `uint32` totals safe, and units × price fits uint256 comfortably | CT-028 (10,000 units at max price, gas < 200k) |
| `MAX_UNIT_PRICE` | 1e18 base units | 1e12 tokens at 6 decimals: far above any real price, and prevents absurd inputs | CT-002 |
| Funding window | 60 s – 30 days | 60 s allows Testnet lifecycle runs. 30 days limits stale offers. | CT-004 |
| Acceptance window | 60 s – 7 days after funding | Forces timely merchant action. Buyers are never locked out for long. | CT-004 |

## Status (derived, never stored)

`closed = now ≥ fundingDeadline || totalUnits == maxUnits`. The status resolves in this order:

1. `cancelled`: CANCELLED
2. `accepted`: ACCEPTED
3. not closed: OPEN
4. units below minimum: FAILED_MINIMUM
5. now before acceptance deadline: AWAITING_ACCEPTANCE
6. otherwise: FAILED_ACCEPTANCE

## Money paths

| Function | Who | Effect |
|---|---|---|
| `joinOrder` | any buyer, OPEN | Pulls exactly `units × base`. Rejects any balance delta that differs (fee-on-transfer). |
| `acceptOrder` | merchant, AWAITING_ACCEPTANCE | Fixes `clearingPrice` and `merchantEntitlement = units × clearing`. No transfer. |
| `claimMerchantProceeds` | anyone, accepted, once | Pays the entitlement to the immutable `payoutRecipient` |
| `claimRebate` | buyer, accepted, once | Pays `deposited − units × clearing`. A zero rebate reverts `NothingToClaim`. |
| `claimRefund` | buyer, FAILED_*, once | Pays the full `deposited` |
| `cancelOrder` | merchant, OPEN with 0 units | Terminal. No money is involved. |

`totalLiabilities` tracks every outstanding entitlement across all orders. The invariant `balanceOf(this) ≥ totalLiabilities` is checked after every fuzz step.
