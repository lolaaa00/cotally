# Demo script (about 6 minutes)

No video has been recorded. This is a storyboard plus executable steps.

## Fully executable today (local chain, no external accounts)

```bash
npm ci && npm run build
npm run test:integration   # prints every real transaction hash: success, failed-minimum, failed-acceptance, 14 rejected attacks
npm run test:e2e           # drives the real UI through create → join → accept → claim → refund → receipt; screenshots in tests/e2e/.artifacts/
npm run dev                # interactive: web :3000, chain :8545 (import a Hardhat dev key into a wallet, add chain 31337)
```

## Storyboard (record on Testnet or Mainnet once deployed; label the network on screen)

| Time | Scene | Action | What to show |
|---|---|---|---|
| 0:00–0:40 | Problem | Landing page worked example | Why this is not bill splitting: unit deposits plus a tier schedule |
| 0:40–1:30 | Merchant | `/create`: product, tiers 5→90 and 10→80, deadlines, payout, review, sign | Immutable-terms warning, offer hash, receipt-derived order ID, share link |
| 1:30–2:45 | Buyers | Two browsers or wallets join 3 and 2 units | Exact approval, provisional price, "Deposit confirmed", funded 5/20 |
| 2:45–3:45 | Clearing | After the funding deadline, the merchant accepts | Status "Minimum met; awaiting merchant", then accepted; clearing price 90 |
| 3:45–4:35 | Settlement | Merchant withdraws 450; buyer claims a 30 rebate | Tx links; dashboard "Rebate claimed" |
| 4:35–5:25 | Failure | A second order below its minimum; after the deadline, the buyer claims a refund | "Minimum was not reached", full refund |
| 5:25–6:00 | Verify | `/receipt?id=…` and `/status` | Conservation check ✓, "Financially accepted ≠ delivered", indexer freshness, known limits |

On Testnet the funding windows can be short (minimum 60 s). Pre-create the failure-path order before recording.
