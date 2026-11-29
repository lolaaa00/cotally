# Demo script (3 minutes)

No video has been recorded yet; the team records it. Everything shown below is real: the live site on QIE Mainnet and the team-operated canary orders of 29 November. Say on screen that the canary wallets belong to the team.

| Time | Scene | What to show and say |
|---|---|---|
| 0:00–0:20 | Problem | Home page. Merchants want volume, buyers want lower prices, and group buys today need someone to collect money, recalculate the discount and hand out refunds. |
| 0:20–0:55 | Pricing check | https://cotally.pages.dev/create, product step, then Pricing with the default 100 → 90 at 5 → 80 at 10. The panel flags the cliff: 9 buyers pay 810, 10 pay 800. Add fixed costs 300 and cost per unit 20; the minimum rises to 4. "Apply correction": the tier becomes 81 and the chart turns green. Costs never leave the browser; the contract does not enforce this check. |
| 0:55–1:25 | Immutable offer | The review step (terms permanent, payout fixed, offer hash). Then the live contract on the explorer: https://mainnet.qie.digital/address/0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca?tab=contract (verified source, caps 50 / 200 QUSDC). |
| 1:25–1:55 | Collective price | https://cotally.pages.dev/order?id=1990:3: the price ladder, two buyers, the second sells it out and the uniform price drops from 0.01 to 0.008 for both. |
| 1:55–2:20 | Settlement | Receipt https://cotally.pages.dev/receipt?id=1990:3: merchant 0.016, rebates 0.002 each, conservation check. Open the acceptance and proceeds transactions on the explorer. Acceptance is a payment event, not proof of delivery. |
| 2:20–2:40 | Failure | Orders 1990:1 (minimum missed) and 1990:2 (merchant missed the acceptance window): each buyer reclaimed the full 0.01 without anyone's permission. |
| 2:40–3:00 | Close | Who it is for first: creators and communities selling workshops and digital bundles to their own audience. Collective pricing with verifiable settlement, not a split payment. Residual risks: QUSDC issuer burn (capped exposure), delivery is off-chain. |

## If something fails during judging

- Order, receipt and claim pages read the contract directly, so they work if the API is down.
- If the QIE RPC is slow, use the explorer links in `JUDGE.md`; every canary transaction is listed there and in `evidence/mainnet/canary.json`.
- Keep a screen recording of the run above as a fallback and label it with its recording date.

## Reproduce locally (no accounts)

```bash
npm ci && npm run build && npm run test:all
npm run dev   # web :3000, local chain :8545
```
