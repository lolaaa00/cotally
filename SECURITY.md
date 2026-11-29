# Security

COTALLY holds buyers' money in an immutable contract on QIE Mainnet. Please read this before depositing.

**Status.** The contract had a limited, AI-assisted external review ([record](docs/security/EXTERNAL_REVIEW.md)) and is covered by automated tests, differential fuzzing, static analysis and a Mainnet canary. It has **not** had a professional security audit. Exposure is capped on chain at 50 QUSDC per order and 200 QUSDC in total; deposit only what you can afford to lose.

## What the contract guarantees, and what it cannot

- **Custody.** Deposits sit in `CotallyOrders` at [`0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca`](https://mainnet.qie.digital/address/0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca?tab=contract). There is no owner, upgrade, pause, administrative withdrawal or fee. Money leaves only as merchant proceeds to the order's fixed payout address, a buyer's rebate, or a buyer's refund.
- **Entitlements.** Every buyer of a failed order is *entitled* to a full refund, and every buyer of an accepted order to their rebate, and nobody can block those claims. Payment of an entitlement still depends on the contract holding the tokens (see QUSDC below).
- **Terms.** Prices, tiers, deadlines and the payout address cannot change after creation.
- **Exposure limits.** `baseUnitPrice × maxUnits` of any order must be at most 50 QUSDC, outstanding liabilities across all orders at most 200 QUSDC, and `joinOrder` refuses new deposits while the token balance is below recorded liabilities. `solvency()` reports balance, liabilities and any deficit; the app shows "Contract backing" on each order and disables checkout during a deficit.
- **Not guaranteed.** Delivery, the merchant's honesty, the merchant's identity, and the behaviour of the payment token.

## Residual risks

1. **QUSDC issuer burn (F-04, High, accepted by the owner).** QUSDC's verified source lets any `VAULT_ROLE` holder burn tokens from any address, and one admin account can grant that role. A burn of COTALLY's balance would leave claims unpayable in part or in full. The caps bound the loss and new deposits stop, but burned tokens cannot be restored and remaining claims are paid first come, first served.
2. **Non-delivery (F-05).** A merchant can accept, withdraw and not deliver. Acceptance is a payment event only.
3. **Shared capacity (F-12).** When outstanding deposits reach 200 QUSDC, new deposits wait until earlier orders settle.
4. **Infrastructure.** QIE RPC availability; the indexer and API are conveniences and claims work without them.
5. **Phishing.** Look-alike sites could ask for approvals. The app shows the full chain, contract and token before every signature; check them.

The full register with dispositions is [docs/security/FINDINGS.md](docs/security/FINDINGS.md).

## Controls and where they are tested

| Threat | Control | Test |
|---|---|---|
| Reentrancy | `nonReentrant`, checks-effects-interactions | `adversarial.test.ts` (reentrant token on join and all claims) |
| Double claims | Flags set before transfer | lifecycle and fuzz tests (`AlreadyClaimed`); Mainnet canary (simulated) |
| Payout redirect | Immutable payout address, never zero, the contract or the token | CT-002, CT-014 |
| Repricing | Immutable tiers, no setters in the ABI | ABI surface test |
| Deadline abuse | Exact boundary guards | CT-009, CT-012 (T−1 / T) |
| Oversubscription | Capacity check before transfer | CT-008 |
| Non-standard tokens | Single fixed token, SafeERC20, exact balance delta | fee-on-transfer, false-return, no-return, paused tokens |
| Conservation | Checked arithmetic, `totalLiabilities` | differential fuzz against an independent model |
| Issuer burn | Caps and insolvency refusal | `exposure.test.ts`; fork rehearsal with a real QUSDC vault-role burn |
| Wrong build deployed | Review bound to source, compiler and lockfile; bytecode compared after deployment | `scripts/lib/common.mjs`, `evidence/mainnet/deployment-check.json` |

Off chain: approvals are exact; live state is re-read and the call simulated before every signature; wrong-network writes are refused; success is shown only after a successful receipt. The API holds no keys; its signed writes cover descriptions and profiles only, using single-use nonces bound to domain, chain, action and subject.

## Reporting a vulnerability

Please report privately to the maintainer, GitHub user [`lolaaa00`](https://github.com/lolaaa00), and do not open a public issue for an unfixed problem. If the repository's "Security" tab offers "Report a vulnerability", use that. Because the contract cannot be paused or upgraded, the response to a confirmed contract issue is to disable checkout in the web app, stop onboarding new orders, and tell participants which claims remain payable.
