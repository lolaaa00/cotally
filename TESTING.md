# Testing

Run everything locally with `npm run test:all` (macOS, Linux or Windows; no accounts needed). The latest results are recorded in [`evidence/local/test-results.json`](evidence/local/test-results.json) together with the commit they ran on; the release gate rejects results recorded for different code. Local and fork results are not Mainnet evidence; Mainnet evidence is listed separately below.

| Layer | Command | What it proves | Latest result |
|---|---|---|---|
| Contract: unit, boundary, adversarial, exposure caps | `npm run test:contracts` | Creation validation; exact deadline boundaries (T−1 / T); tiers; capacity; acceptance rules; proceeds, rebates, refunds; cancellation; cross-order isolation; unsolicited transfers; maximum bounds and gas; reentrancy; fee-on-transfer, false-return, no-return, paused and 18-decimal tokens; per-order and total caps; refusal of deposits during a deficit | 53 passing |
| Differential fuzz (extended) | `FUZZ_RUNS=60 FUZZ_STEPS=120 FUZZ_SEED=7000 npm run test:contracts` | 7,200 random actions; contract checked against an independent model after every step; drained to zero liabilities | [`evidence/local/fuzz-extended.log`](evidence/local/fuzz-extended.log) |
| Pricing engine and shared code | `npm test -w packages/shared` | Every quantity evaluated; cliffs, loss ranges, capacity; corrections are contract-valid, cliff-free and above the profit floor (400-case property test, mutation-checked); canonical JSON and offer hash; bigint money | 26 passing |
| Chain package | `npm test -w packages/chain` | Network identities; manifests never claim fake deployments; event decoding | 4 passing |
| API and indexer (workerd + D1) | `npm test -w apps/api` | Config fail-fast; sign-in replay, expiry, signer, chain, origin and subject checks; receipt-proven linking; checkpointing, idempotent rescans, reorg rewind, RPC failure handling; rate limiting | 20 passing |
| Web unit | `npm test -w apps/web` | URL parsing, error mapping, fail-closed Mainnet configuration; display rules for offer cards, failure outcomes, tier labels, discovery order, capacity and buyer next steps | 20 passing |
| Local lifecycle | `npm run test:integration` | Success, failed minimum, failed acceptance and 14 rejected attacks on a local node, with exact balance reconciliation | 27/27 checks, 20 transactions ([`lifecycle.json`](evidence/local/lifecycle.json)) |
| Browser (Playwright) | `npm run test:e2e` | Every route; wallet missing or rejected; merchant create with the pricing check and correction; price ladder; wrong network; exact approval; rejected and successful join; insufficient balance; refresh; accept, withdraw, rebate, refund; receipt conservation; API outage; tampered description; failed-order labels; capacity on `/status`; 320 / 360 / 768 / 1024 px; keyboard; content without JavaScript; live theme switch; ivory marketplace in dark mode; readable claim button; zero layout shift on order and receipt pages with a slow description (375 and 1440 px); slow description service capped; keyboard-only approve and deposit; phone wallet guidance; dashboard claim summary | 18 passing |
| Security | `npm run test:security` | Solhint (0 warnings); Slither (no High or Medium; 2 Low timestamp findings by design); npm audit of shipped dependencies. Slither needs `solc` 0.8.28 on `PATH` (solc-select); without it the gate fails rather than passing | PASS |
| Production CSP | `node --test scripts/lib/csp.test.mjs` | `connect-src` lists only exact https origins; refuses http and malformed URLs; changes only that directive in `_headers` (not part of `npm test`) | 5 passing |
| Mainnet fork (local anvil, real QUSDC state) | `npm run rehearse:mainnet-fork` | Full lifecycle against real QUSDC; a real vault-role burn then refused deposits; proposed caps enforced; deployed bytecode equals the build | 30/30 ([`fork-rehearsal.json`](evidence/mainnet/fork-rehearsal.json)) |

## Mainnet evidence (real transactions)

| What | Result | Where |
|---|---|---|
| Deployment checked through two independent RPCs | Token, caps, zero liabilities, runtime bytecode equal to the build | [`deployment-check.json`](evidence/mainnet/deployment-check.json) |
| Explorer source verification | Fully verified | [`verification.json`](evidence/mainnet/verification.json) |
| Own-funds canary (team wallets) | 17/17 receipts; accepted order with rebates, failed-minimum and failed-acceptance refunds; exact reconciliation | [`canary.json`](evidence/mainnet/canary.json) |
| Canary wallet funding | First attempt ran out of gas (QIE's `eth_fillTransaction` under-estimated; no QUSDC moved); fixed and re-run successfully | [`canary-funding-attempt-1-out-of-gas.json`](evidence/mainnet/canary-funding-attempt-1-out-of-gas.json), [`canary-funding.json`](evidence/mainnet/canary-funding.json) |

GitHub Actions runs the quality checks on Ubuntu, Windows and macOS, the contract and security checks with Slither, the browser tests, and the release report: [Actions](https://github.com/lolaaa00/cotally/actions), [`evidence/ci/remote-ci.json`](evidence/ci/remote-ci.json).

## Accessibility and layout

Checked on 1 December 2026 with axe-core 4.14 (already installed through eslint-plugin-jsx-a11y) running WCAG 2.0, 2.1 and 2.2 A and AA rules inside Playwright against the local stack: every route in light and dark, the connected checkout, the claim journey and a failed order, plus horizontal overflow at 375, 768, 1024 and 1440 px. Result: no violations and no overflow after the fixes listed in the changelog. The audit script is not part of the repository or CI; the e2e suite keeps the overflow, contrast and no-JavaScript regressions covered.

## Not verified

- **Real QIE Wallet extension.** Automated tests use an injected test wallet; the manual check in [`docs/testing/MANUAL_WALLET_CHECKLIST.md`](docs/testing/MANUAL_WALLET_CHECKLIST.md) has not been performed yet.
- **Public QIE Testnet.** Waived by the owner on 23 November 2026 (faucet offline); the Mainnet-fork rehearsal replaced it ([`docs/decisions/testnet-waiver.json`](docs/decisions/testnet-waiver.json)).
- **Real phones.** Layout is checked in emulated viewports only; iOS Safari and Android Chrome have not been checked on devices.
- **Professional audit.** Not done; see [docs/security/EXTERNAL_REVIEW.md](docs/security/EXTERNAL_REVIEW.md) for the limited review that was.

## Problems found by testing

Among others, documented in [docs/security/FINDINGS.md](docs/security/FINDINGS.md) and the commit history: a Slither storage false positive fixed by restructuring tier storage; stale tier validation in the create form; the dashboard missing orders joined since the last indexer run; local configuration leaking into a production build (caught by the deploy script's bundle check); and QIE's `eth_fillTransaction` mis-estimating gas, which made a real funding transaction fail.
