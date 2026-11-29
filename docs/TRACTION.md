# Traction

**Current state (29 Nov 2026): no customer or merchant adoption yet.** COTALLY is live on QIE Mainnet (`0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca`). The only activity on it is the team-operated canary of 29 November: three orders and 17 transactions from the three wallets in `docs/traction/excluded-wallets.md`, moving 0.016 QUSDC of net value. That proves the settlement, rebate and refund mechanics with real QUSDC; it is not traction and is excluded from every adoption figure.

## What will be counted (methodology)
Metrics come from indexed `CotallyOrders` events, shown on `/status` and returned by `GET /api/v1/metrics/public`:

| Metric | Event basis | Caveat |
|---|---|---|
| Orders created | `OrderCreated` | Not merchant adoption |
| Orders with deposits | distinct `orderId` in `OrderJoined` | — |
| Orders accepted | `OrderAccepted` | **Not** proof of delivery |
| Units funded / deposit volume | sum over `OrderJoined` | Not revenue |
| Proceeds, rebates and refunds withdrawn | `MerchantProceedsClaimed`, `RebateClaimed`, `RefundClaimed` | Only amounts actually claimed |
| Distinct contributing addresses | distinct `buyer` | Wallets are not people |

**Separation rules**

- Testnet and Mainnet are reported separately. The API flags `isProductionTraction=false` for Testnet.
- Team, QA and canary wallets are listed in `docs/traction/excluded-wallets.md` and excluded from any adoption claim.
- Accepted orders are never described as fulfilled. Fulfilment is reported only from independent merchant or buyer feedback.

## Real-world validation tracking
- `docs/traction/merchant-interviews.md`: interview log template (no personal data in the repo; anonymise names).
- `docs/traction/excluded-wallets.md`: wallets that must not count as customers.
