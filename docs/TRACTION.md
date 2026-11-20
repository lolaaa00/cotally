# Traction

**Current state (20 Nov 2026): zero.** There are no real merchants and no real customers, and no Testnet or Mainnet deployment exists. Nothing on the site, in these docs or in the submission claims otherwise.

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
