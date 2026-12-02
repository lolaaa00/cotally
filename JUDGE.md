# COTALLY: guide for judges

**COTALLY is merchant-committed collective purchasing infrastructure on QIE.** Merchants publish volume-discount schedules that are checked for economic cliffs, buyers fund independently, and one immutable contract settles a single uniform price, exact merchant proceeds, individual rebates and refunds when an order fails.

Track: Commerce & Real World · Status as of 29 November 2026

| | |
|---|---|
| App | https://cotally.pages.dev (QIE Mainnet; checkout open within the on-chain caps) |
| Contract | [`0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca`](https://mainnet.qie.digital/address/0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca?tab=contract), source fully verified |
| Deployment | Tx [`0x07f4…340f`](https://mainnet.qie.digital/tx/0x07f415c0ff82b023fc947281d9b7003ccfcb8b730f6e3f2724f781b6a0a7340f), block 12238485, 28 Nov 2026 |
| Contract built from | Commit [`fbe2067`](https://github.com/lolaaa00/cotally/commit/fbe2067703d50d55023023ac988620500c5cabca); contract source unchanged since the reviewed commit [`9f78db3`](https://github.com/lolaaa00/cotally/commit/9f78db3d941bc8d9c32bdfa4275a87f781a23490) |
| Exposure caps | 50 QUSDC per order, 200 QUSDC outstanding in total (immutable) |
| Security review | Limited, AI-assisted external review with public sign-off ([record](docs/security/EXTERNAL_REVIEW.md)). Not a professional audit. |
| Repository | https://github.com/lolaaa00/cotally (public, MIT) |

## The idea in one minute

With one uniform price, each new discount tier reprices every unit already sold. Schedule 100 → 90 at 5 units → 80 at 10 units: nine buyers pay 810 and ten pay 800, so the tenth buyer costs the merchant money. COTALLY checks every possible group size before an offer is published and suggests the smallest fix.

- **Revenue only:** raise the 10-unit price to 81 (10 × 81 = 810 ≥ 9 × 90).
- **With private costs** (fixed 300, 20 per unit): profit falls from 330 at 9 units to 300 at 10, and 3 units lose money. The fix raises the 10-unit price to 83 and the minimum to 4.

Then the contract takes over: buyers deposit the maximum price, the final quantity sets one price for everyone, the merchant receives exactly `units × price`, each buyer claims the difference as a rebate, and if the order fails each buyer claims a refund without anyone's permission. The pricing check is application-level; the contract does not enforce profitability.

## Try it without spending

1. **Pricing check:** open https://cotally.pages.dev/create, fill the product step, continue to Pricing and keep the default schedule. The panel flags the cliff and proposes 80 → 81. Enter fixed costs 300 and cost per unit 20 to see the profit-based correction. "Apply correction" rewrites the tiers. The figures never leave your browser.
2. **A settled order:** https://cotally.pages.dev/order?id=1990:3 and its [receipt](https://cotally.pages.dev/receipt?id=1990:3).
3. **Live system status:** https://cotally.pages.dev/status (RPC, contract checks, API, indexer lag, on-chain metrics).

## Mainnet evidence

Three team-operated canary orders with real QUSDC, 29 November 2026. These used the team's own wallets ([excluded from adoption figures](docs/traction/excluded-wallets.md); every transaction is in [`evidence/mainnet/canary.json`](evidence/mainnet/canary.json)); they prove the mechanics, not customer demand.

| Order | Scenario | Result |
|---|---|---|
| [#3](https://cotally.pages.dev/order?id=1990:3) | Two buyers deposit 0.01 each; the second sells it out and the tier at 2 units drops the price to 0.008 | Merchant accepts ([tx](https://mainnet.qie.digital/tx/0xd8f482b6fdd38525c57dd2f73e51ee0302fd283794b6b68dce967434365704a9)) and receives 0.016 ([tx](https://mainnet.qie.digital/tx/0x42e90b262111174437511d1a47ce9838c15bad542f6b0cbdf974b99cc7c953de)); rebates of 0.002 each ([1](https://mainnet.qie.digital/tx/0xd10f78005e1c11c255fb5672efb8844a5c5374af2920d19f734ad6ce21938ea8), [2](https://mainnet.qie.digital/tx/0xf614514e2bdfd842384d36cce6ca3b94bf65fea07d069aeb79cd897fc48d4547)). 0.016 + 0.004 = 0.020 deposited |
| [#1](https://cotally.pages.dev/order?id=1990:1) | One buyer, minimum of 2 not reached | Buyer reclaims 0.01 after the deadline ([tx](https://mainnet.qie.digital/tx/0x5d7bce46575c4c30267dec9da8275295e472264e4582a278b81f485bc20f0a88)) |
| [#2](https://cotally.pages.dev/order?id=1990:2) | Minimum met, merchant lets the acceptance window pass | Buyer reclaims 0.01 ([tx](https://mainnet.qie.digital/tx/0xc842ef9471bb66286ea020dbd7b27dd15f53286acfbbad02eefd5b89795bd58d)) |

All 17 canary transactions succeeded; duplicate claims and late acceptance were refused in read-only checks against the live contract; afterwards the contract held 0 QUSDC and owed 0. Full record: [`evidence/mainnet/canary.json`](evidence/mainnet/canary.json). Deployment checks: [`deployment-check.json`](evidence/mainnet/deployment-check.json), [`verification.json`](evidence/mainnet/verification.json).

## Engineering evidence

| What | Result | Where |
|---|---|---|
| Full local suite (`npm run test:all`) | Build, typecheck, lint; 53 contract tests; 70 unit tests; 27/27 lifecycle checks; Slither, Solhint, npm audit; 18/18 browser tests | [`evidence/local/test-results.json`](evidence/local/test-results.json) |
| Pricing engine | Every quantity evaluated in integer arithmetic; 400-case randomised property test; mutation-checked | [`economics.test.ts`](packages/shared/src/economics.test.ts) |
| Exposure caps | Each safeguard has a test that fails if it is removed | [`exposure.test.ts`](packages/contracts/test/exposure.test.ts) |
| Mainnet fork rehearsal (local anvil, real QUSDC) | 30/30 checks, including a real vault-role burn and the contract then refusing deposits | [`fork-rehearsal.json`](evidence/mainnet/fork-rehearsal.json) |
| GitHub Actions (Ubuntu, Windows, macOS, contracts and security, browser tests, release report) | Passed at commit `70706e8` (run 46646710135, all six jobs) but has not been rerun against the current code, so the current release report records it as `NOT_RUN` | [Actions](https://github.com/lolaaa00/cotally/actions), [`remote-ci.json`](evidence/ci/remote-ci.json) |
| Release gates | Overall `SUBMISSION_READY` at commit `c2a1a32` (achieved: `LOCAL_READY`, `TESTNET_READY`, `MAINNET_CANDIDATE`, `MAINNET_VERIFIED`, `SUBMISSION_READY`). The reviewer, ometere123, renewed the limited contract security sign-off on commit [`70706e8`](https://github.com/lolaaa00/cotally/commit/70706e814317b97cd21e087baf4fad7285619131#commitcomment-212677751) on 1 December. A later security patch pinned `ws` to 8.23.0 (GHSA-37g9-w4hg-h9qr), which changed `package-lock.json` but not the contract source, compiler configuration or contract package; the reviewer has not reviewed that change, and the owner accepted it, so the review check is reported as waived, not passed. That review is limited and AI-assisted, not a professional audit, and its original findings and conditions still apply. Public Testnet was waived by the owner, not passed. | [`evidence/RELEASE_REPORT.md`](evidence/RELEASE_REPORT.md) |

## Limitations

Acceptance is a payment event, not proof of delivery. QUSDC's vault role can burn tokens from any address including COTALLY's escrow; the caps limit the loss and new deposits stop, but refunds and rebates are entitlements that can be paid only while the contract holds the tokens. All orders share the 200 QUSDC cap. QIE Wallet works through the standard wallet interface; it has been tested automatically with an injected test wallet, and a manual check with the real extension is listed in [`docs/testing/MANUAL_WALLET_CHECKLIST.md`](docs/testing/MANUAL_WALLET_CHECKLIST.md). No external merchants or customers yet. More: [SECURITY.md](SECURITY.md), [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).

## If something fails during judging

Order, receipt and claim pages read the contract directly and work without the API. Every canary transaction is linked above and listed in `evidence/mainnet/canary.json`, so the evidence can be checked on the explorer even if the app or an RPC is slow.
