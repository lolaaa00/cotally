# COTALLY for judges

**COTALLY turns individual demand into commercially sustainable collective discounts.** Merchants design a quantity-discount schedule that Cotally checks for economic cliffs, commit the terms immutably on QIE, and let buyers unlock one uniform price with verifiable proceeds, individual rebates and refunds when an order fails.

Track: Commerce & Real World. Repository: https://github.com/lolaaa00/cotally (private until the owner makes it public for judging).

| | Status on 28 November 2026 |
|---|---|
| Public app | https://cotally.pages.dev (QIE Mainnet only). Checkout is open (owner approved on 29 Nov after the canary passed), within the immutable caps of 50 QUSDC per order and 200 QUSDC outstanding in total. API: https://cotally-api-mainnet.ayoolarachi.workers.dev/api/v1/health |
| QIE Mainnet contract | [`0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca`](https://mainnet.qie.digital/address/0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca?tab=contract), source fully verified; deployed 28 Nov 2026 in tx `0x07f415c0ff82b023fc947281d9b7003ccfcb8b730f6e3f2724f781b6a0a7340f` (block 12238485) from commit `fbe2067`, caps 50 / 200 QUSDC |
| Released commit | PENDING |
| External security review | Limited, AI-assisted review signed off by ometere123 for commit 9f78db3; not a professional audit (`docs/decisions/independent-review.json`) |

## The idea in one minute

With a uniform clearing price, each new discount tier reprices every unit already sold. A schedule of 100 → 90 at 5 units → 80 at 10 units looks generous, but nine buyers pay the merchant 810 and ten pay 800: the tenth buyer costs the merchant money. Cotally's pricing check evaluates every possible group size from the minimum to the maximum, flags these cliffs (and, with private cost estimates, every quantity below the merchant's profit floor), and proposes the smallest correction, here 80 → 81. It never changes the deposit price and never deepens a discount. The check is application-level; the contract settles exactly the terms the merchant signs.

On chain, buyers each deposit the maximum unit price for their units. When funding closes, the final quantity selects one price for everyone. The merchant must accept within a window and then receives exactly `units × price`; each buyer claims their own rebate. If the minimum is missed or the merchant does not accept in time, each buyer claims a full refund without anyone's permission.

## Try the pricing check (no wallet, no funds)

Open https://cotally.pages.dev/create, fill the product step, then on Pricing keep the default schedule. The "Will this schedule pay?" panel shows the cliff at 10 units and "Tier at 10 units: 80 → 81". Enter fixed costs of 300 and a cost per unit of 20 to see the minimum rise to 4 units. "Apply correction" rewrites the tiers; the chart turns green. Costs never leave the browser.

## Evidence, by kind

| Kind | What was verified | Where |
|---|---|---|
| Local tests | Commit 8636aae, clean tree: build, typecheck, lint; 53 contract tests; 55 unit tests; 27/27 local lifecycle checks; Slither, Solhint and npm audit; 13/13 browser tests | `evidence/local/test-results.json`, `npm run test:all` |
| Pricing engine | Every quantity evaluated with bigint arithmetic; 400-case randomised property test (every suggestion is contract-valid, cliff-free and above the floor); mutation check | `packages/shared/src/economics.test.ts` |
| Exposure controls | Per-order deposit cap, total-liability cap and refusal of new deposits while the contract holds less than it owes; each safeguard is covered by a test that fails if it is removed | `packages/contracts/test/exposure.test.ts` |
| Mainnet fork (local, real QUSDC code and state) | 29/29 checks at commit 8636aae: full lifecycle, a real QUSDC vault-role burn of the escrow (refund then reverts), new deposits refused after the burn, and the proposed Mainnet caps enforced | `evidence/mainnet/fork-rehearsal.json` |
| Canary script on a chain-1990 fork | Accepted, failed-minimum and failed-acceptance orders reconcile exactly; duplicates refused. Fork only, not Mainnet | `evidence/mainnet/canary-fork-rehearsal.json` |
| Read-only Mainnet | Chain 1990, QUSDC code and decimals, gas estimate with real constructor arguments, deployer balance | `evidence/mainnet/readiness.json` |
| GitHub Actions | Ubuntu, Windows, macOS, contracts and security, browser tests | `evidence/ci/remote-ci.json` |
| Live Mainnet | Deployed and source-verified; checked through two independent RPCs (token, caps, zero liabilities, runtime bytecode equals the reviewed build) | `packages/chain/deployments/mainnet.json`, `evidence/mainnet/deployment-check.json`, `evidence/mainnet/verification.json` |
| Live Mainnet canary (team wallets, real QUSDC) | PASS on 29 Nov: 17/17 receipts successful; every QUSDC balance reconciles exactly; contract owes nothing afterwards; checked again through a separate RPC | `evidence/mainnet/canary.json` |

## Live Mainnet evidence you can inspect without spending

Three team-operated canary orders on QIE Mainnet, 29 November 2026 (wallets listed in `docs/traction/excluded-wallets.md`; this is proof of mechanics, not customer demand):

- **Order 3, accepted** ([order](https://cotally.pages.dev/order?id=1990:3), [receipt](https://cotally.pages.dev/receipt?id=1990:3)). Base 0.01 QUSDC, tier at 2 units → 0.008. Two buyers each deposit 0.01; the second sells it out and the price drops for both. Merchant accepts ([tx](https://mainnet.qie.digital/tx/0xd8f482b6fdd38525c57dd2f73e51ee0302fd283794b6b68dce967434365704a9)) and receives exactly 0.016 ([tx](https://mainnet.qie.digital/tx/0x42e90b262111174437511d1a47ce9838c15bad542f6b0cbdf974b99cc7c953de)); each buyer claims a 0.002 rebate ([1](https://mainnet.qie.digital/tx/0xd10f78005e1c11c255fb5672efb8844a5c5374af2920d19f734ad6ce21938ea8), [2](https://mainnet.qie.digital/tx/0xf614514e2bdfd842384d36cce6ca3b94bf65fea07d069aeb79cd897fc48d4547)). 0.016 + 0.002 + 0.002 = 0.020 deposited.
- **Order 1, minimum missed** ([order](https://cotally.pages.dev/order?id=1990:1)). One buyer deposits 0.01 against a minimum of 2 units; after the deadline the buyer reclaims 0.01 with no one's permission ([tx](https://mainnet.qie.digital/tx/0x5d7bce46575c4c30267dec9da8275295e472264e4582a278b81f485bc20f0a88)).
- **Order 2, merchant did not accept** ([order](https://cotally.pages.dev/order?id=1990:2)). Minimum met, but the merchant let the acceptance window pass; the buyer reclaims 0.01 ([tx](https://mainnet.qie.digital/tx/0xc842ef9471bb66286ea020dbd7b27dd15f53286acfbbad02eefd5b89795bd58d)).

Duplicate claims and late acceptance were checked read-only against the live contract and refused. Net effect: merchant +0.016, each buyer −0.008, contract balance and liabilities back to 0.

## What COTALLY does not do

Acceptance is a financial event, not proof of delivery. QUSDC's vault role can burn tokens from any address, including COTALLY's escrow (finding F-04, accepted by the owner). The contract caps exposure and refuses new deposits during a shortfall, but cannot restore burned tokens; during a shortfall, claims are paid first come, first served. There has been no professional security audit; a limited, AI-assisted external review found no further Critical or High issue in its scope. There are no external merchants or customers yet (`docs/TRACTION.md`).

## If something fails during judging

All order, receipt and claim pages read the contract directly; they work without the API. Claims can also be made from the explorer's contract page once the source is verified. The recorded demo and the evidence files above are the fallback; they are labelled with the network they came from.
