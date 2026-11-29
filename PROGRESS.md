# COTALLY progress

This is the single execution record. Last updated 28 November 2026. Submission closes 30 November 2026, 23:59 CET. Work happens on `main` only, committed under the owner's git identity.

## Where things stand

CotallyOrders is deployed on QIE Mainnet at `0xEAB448Ffa95E1fdeD268488F2fc8d059BAbA71Ca` (tx `0x07f415c0ff82b023fc947281d9b7003ccfcb8b730f6e3f2724f781b6a0a7340f`, block 12238485, commit `fbe2067`, caps 50 / 200 QUSDC, deployment cost 0.0026 QIE) and its source is fully verified on mainnet.qie.digital. Two independent RPCs confirm the token, caps, zero liabilities and that the runtime bytecode equals the reviewed build. On 29 November the team-operated canary passed on Mainnet with 0.01 QUSDC units (orders 1–3: failed minimum, failed acceptance, accepted with rebates). Funding the canary wallets first failed once: viem estimated a QUSDC transfer at 21,584 gas through QIE's `eth_fillTransaction`, so that transaction ran out of gas (no QUSDC moved, 0.000029 QIE spent); the scripts now estimate via `eth_estimateGas` and replay each call at its exact gas limit before sending. The app is hosted at https://cotally.pages.dev with the production API and indexer running; checkout stays view-only until the own-funds canary passes and the owner approves public checkout (`docs/decisions/public-checkout.json`). The production build no longer picks up `apps/web/.env.local` and its CSP no longer allows local hosts. The first broadcast attempt failed before signing because QIE's `eth_fillTransaction` reverts when it must estimate gas; the scripts now set gas, price, nonce and chain explicitly.

| Item | Status | Evidence |
|---|---|---|
| Pricing check (cliffs, profit floor, correction) | LOCAL_PASS | `packages/shared/src/economics.ts` and tests; browser test in `tests/e2e/cotally.spec.ts` |
| Exposure caps and insolvency refusal in the contract | LOCAL_PASS, FORK_PASS | `packages/contracts/test/exposure.test.ts`, `evidence/mainnet/fork-rehearsal.json` |
| Full local suite at 8636aae (clean) | LOCAL_PASS | `evidence/local/test-results.json` |
| Mainnet-fork rehearsal, 29 checks | FORK_PASS | `evidence/mainnet/fork-rehearsal.json` |
| Canary script rehearsed on a chain-1990 fork | FORK_PASS | `evidence/mainnet/canary-fork-rehearsal.json` |
| Release gates | SUBMISSION_READY (Testnet waived, not passed); GitHub Actions green on e0bed4f | `evidence/release-status.json`, `evidence/RELEASE_REPORT.md`, `evidence/ci/remote-ci.json` |
| Mainnet deployment and source verification | LIVE_PASS | `packages/chain/deployments/mainnet.json`, `evidence/mainnet/deployment-check.json`, `evidence/mainnet/verification.json` |
| Own-funds Mainnet canary | LIVE_PASS (29 Nov): 17/17 receipts, exact reconciliation, rechecked through a separate RPC. Team wallets only | `evidence/mainnet/canary.json`, `evidence/mainnet/canary-funding.json` |
| Production API, D1 and Pages | LIVE_PASS (checkout open since 29 Nov, owner-approved): https://cotally.pages.dev, API https://cotally-api-mainnet.ayoolarachi.workers.dev, D1 `cotally-mainnet`, indexer running | `evidence/cloudflare/` |
| Public Testnet | Waived by the owner on 23 November | `docs/decisions/testnet-waiver.json` |
| QIE ID, QIEDEX funding, private digital fulfilment | DEFERRED (P1; not started so P0 is not put at risk) | |
| External merchants or customers | None yet | `docs/TRACTION.md` |

## Changes on 28 November

The contract gained three exposure controls before its first Mainnet deployment, in response to finding F-04 (QUSDC's vault role can burn tokens from any address, including the escrow). Each order's potential deposits (`baseUnitPrice × maxUnits`) are capped, total outstanding liabilities across all orders are capped, and `joinOrder` refuses new deposits while the contract holds fewer tokens than it owes. The caps are immutable constructor arguments; a `solvency()` view reports balance, liabilities and any deficit. The app shows "Contract backing" on each order, disables checkout during a deficit, explains the new errors and states the total cap in the Mainnet risk notice. These controls limit and stop the growth of exposure; they cannot restore burned tokens, and during a deficit claims are paid first come, first served. Five new contract tests cover them, and removing any one safeguard makes a test fail. On the fork, a real vault-role burn now leaves new deposits refused with `PoolInsolvent`, and the proposed caps reject an over-cap order.

The release gates now read recorded decisions instead of a hard-coded "not run". `docs/decisions/independent-review.json` holds what is known about the external review (the reviewer accepted the invitation and, per the owner, did product, competitive, architectural and technical reviews with AI assistance; no findings, reviewed commit or security sign-off are recorded). It counts only as a reviewer sign-off tied to a commit with the contract unchanged since, or as an owner waiver that is reported everywhere as "no independent security review". `docs/decisions/exposure-caps.json` proposes 50 QUSDC per order and 200 QUSDC in total and must be approved by the owner. The Mainnet authorisation phrase now binds the caps as well as the chain, token, signer and commit; the deploy script records the transaction hash before waiting for the receipt and checks both caps and zero liabilities afterwards. Missing deployer gas information now blocks readiness instead of being ignored.

`scripts/mainnet-canary.mjs` (`npm run canary:mainnet`) is the owner-run, bounded canary: an accepted order with two buyers and rebates, a failed-minimum refund and a failed-acceptance refund, with exact balance reconciliation and a refusal to run twice. It passed on a local fork configured as chain 1990, including refusal of a wrong authorisation phrase.

`scripts/deploy-cloudflare.mjs` now requires an explicit `COTALLY_ENV`, works with the existing `wrangler login` session, finds or (with `--create-d1`) creates the D1 database, sets a random rate-limit salt secret, refuses production from a dirty tree or without a verified Mainnet manifest, checks the bundle for local configuration, and records the real URLs. Production builds no longer offer Testnet or the local chain, and checkout stays off until the canary passes.

Also on 27 November: the pricing check and its correction in the offer wizard, the price ladder on checkout, and CI made commit-aware. GitHub Actions passed on 4d0e71d; it has not yet run on today's commits.

## Owner decisions needed

1. Exposure caps: APPROVED by the owner on 28 November (50 QUSDC per order, 200 QUSDC total; intended unit prices around 0.01 QUSDC).
2. Record the review: either the reviewer's own findings and sign-off for a named commit, or your written waiver.
3. Run the Mainnet deployment yourself with the printed phrase, then the canary with two new buyer wallets holding 0.02 QUSDC and a little QIE each.
4. Approve creating the free-tier Cloudflare resources (D1 `cotally-mainnet`, Worker `cotally-api-mainnet`, Pages project `cotally`) on your account, and decide when to make the repository public.

The human team must also write the team contribution statement, record the demo video and submit on hackathon.qie.digital.

On 29 November the owner approved public checkout in writing (`docs/decisions/public-checkout.json`) after the canary passed; the site was redeployed with checkout enabled. Note: the public metrics on `/status` currently show only the team canary activity (3 orders, 2 buyer wallets), which is excluded from adoption figures in `docs/TRACTION.md`.
