# Verification, QA and Evidence Test Plan

**Scope:** COTALLY v1 | **Approach:** independent evidence gates | **Status:** planned tests, none claimed to have passed

## 1. Verification principle

A feature is complete only when source code exists, runs, and has supporting test/evidence at the appropriate level. No successful `eth_sendRawTransaction` response is sufficient: check the chain, receipt status, event and final balance/entitlement. Distinguish local simulator, public QIE Testnet, Mainnet canary and external user traction.

## 2. Test environments

| Environment | Chain/payment | Use | Evidence |
|---|---|---|---|
| Local Hardhat simulated chain | Local mock ERC-20 | Fast exhaustive tests, simulated clock, fuzz sequences | Test output and local fixtures |
| QIE Testnet 1983 | MockQUSDC with 6 decimals | Actual RPC, wallet, gas, receipts, on-chain transitions | Real addresses/blocks/receipts, direct state calls |
| QIE Mainnet 1990 | Real QUSDC | Approved low-value canary after full gates | Real token balances and receipts; no fake pilot transactions |
| Cloudflare Pages/Workers Free | Static frontend / D1 | Web routing, API, indexing, quotas and fallback | Real deployment URL and health checks when authorised |

## 3. Contract scenario matrix

| ID | Scenario | Expected result |
|---|---|---|
| CT-001 | Valid merchant creates offer | Stored terms/tiers and event match signed input |
| CT-002 | Zero price/hash/recipient, bad min/max | Revert without state changes |
| CT-003 | Duplicate/unsorted/invalid tier | Revert |
| CT-004 | Invalid timestamp: exact start, too near/far | Revert or honour exact specified boundaries |
| CT-005 | One buyer commits multiple times | Units and deposit accumulate exactly |
| CT-006 | Multiple buyers cross a tier | Provisional tier computed, final fixed only on acceptance |
| CT-007 | Order reaches max before deadline | Funding immediately closed; merchant can accept if minimum met |
| CT-008 | At max, another join | Revert, no overpayment |
| CT-009 | At exact funding deadline | New join reverts |
| CT-010 | Minimum not met after funding close | All buyers can refund full deposits; merchant cannot withdraw |
| CT-011 | Minimum met, acceptance timely | Final tier fixed, merchant entitled exact value |
| CT-012 | Merchant acceptance at exact deadline | Reverts; refunds available |
| CT-013 | Nonmerchant attempts acceptance | Reverts |
| CT-014 | Merchant claims once | Fixed payout recipient gets exact amount; second claim fails |
| CT-015 | Buyer claims rebate | Exact rebate, correct recipient, second claim fails |
| CT-016 | Zero rebate | Consistent zero-claim behaviour; no false payment |
| CT-017 | Buyer claims failed-order refund | Full deposited amount returned, second claim fails |
| CT-018 | Accepted order refund attempt | Reverts |
| CT-019 | Failed order merchant proceeds attempt | Reverts |
| CT-020 | Cancel empty open order | Succeeds, cannot fund afterwards |
| CT-021 | Cancel funded order | Reverts |
| CT-022 | Fee-on-transfer or false-return token | Revert/reject or deterministic tested SafeERC20 behaviour |
| CT-023 | Reentrancy attacker | Cannot withdraw twice or corrupt cross-order accounting |
| CT-024 | Multiple orders with same buyers | Isolated accounting |
| CT-025 | Unsolicited token balance sent to contract | Does not inflate deposits/entitlements |
| CT-026 | Malicious/invalid order ID | Clean revert or read status error |
| CT-027 | Event fields | Agree with stored order ID, amounts, participant and receipt |
| CT-028 | Largest allowed tiers/units | Calculations safe, bounded gas |
| CT-029 | Different token decimals in mocks | Token-bound arithmetic does not assume 18 decimals |
| CT-030 | Reorg or duplicated transaction at indexing layer | No double count in app metrics |

## 4. Financial invariant fuzzing

Implement a pure independent TypeScript model (`OrderModel`) that takes generated actions in varied orders: create, join, time advance, accept, claim merchant, claim buyer, refund, cancel. Compare every reachable state and token liability to Solidity. Enforce invariants F1–F10 from `03_CONTRACT_SPEC.md` after each action. Use seeds and print reproducible failing scenarios.

Define contract-wide outstanding liability across all orders, and ensure balance covers it, accounting for unsolicited transfers and any attempted malicious token behaviour. For each valid accepted order, validate base-price deposits minus merchant proceeds equals aggregate rebates before claims, and validate cumulative balance after withdrawals. Test exactly-at-deadline and one-second-before/after cases.

## 5. Wallet and browser tests

Test with Playwright against a local EVM and deterministic browser provider where possible. Also provide manual acceptance steps for a real injected wallet if extension automation is unavailable.

Cases: wallet not installed, more than one injected provider, rejection, wrong network, account switch during pending transaction, insufficient test QIE gas, insufficient QUSDC balance, allowance too low, approve success but join failed, user rejects join, transaction replaced/reverted, page refresh mid-pending, offline API, invalid offer URL, tampered product metadata, direct chain fallback, mobile 360px layout and keyboard accessibility.

**Do not equate browser provider mocks with live QIE Wallet compatibility.** Record real extension/browser tests separately.

## 6. Worker, D1 and indexer tests

- D1 migration on clean database, restart and repeat/migrate forward.
- Duplicate event, log ordering, block hash disagreement, replay/rollback.
- RPC method failure/429, timeouts, malformed responses and too-large `eth_getLogs` ranges.
- Cursor persisted after successful batch, not before.
- Wrong chain, contract and token rejected.
- Signed auth replay, expired nonce, signer mismatch, chain/domain/action mismatch, concurrent consume.
- Offer content hash mismatch and immutable metadata insert.
- API pagination bounds, SQL parameterization, content length, CORS and rate-limit handling.
- Worker CPU/time/subrequest budget measurement with published Free quota.
- API outage does not block financial claims via direct contract client.

## 7. Actual QIE Testnet lifecycle runs

Preconditions: funded wallet on chain 1983, live reachable RPC, deployed MockQUSDC, source/reviewed CotallyOrders, exact addresses/ABI, fresh funding timestamps. Tests must either use transaction-driven max-capacity closure or reasonable short deadlines; never manipulate public Testnet block time as though it were local.

| Journey | On-chain steps | Evidence |
|---|---|---|
| T-01 Successful discounted sale | Mint mock to buyers → approvals → joins to max/tier → merchant accept → proceeds claim → rebates | All tx hashes, status 1, block numbers, token balance delta, event decode |
| T-02 Minimum failure | Create nonqualifying offer → join fewer than min → natural time expiry → buyer refunds | Exact refund and no merchant proceeds |
| T-03 Merchant failure | Meet min → funding closes → acceptance deadline expires → full buyer refunds | Time/block evidence and refund receipts |
| T-04 Resistance | Overfill, wrong merchant, repeated claims, early/late attempts, wrong token | Expected revert receipts or documented simulation results |
| T-05 Web integration | Real Testnet wallet → browser order creation/join/claim | Browser evidence plus chain receipts |

If the operator cannot wait for Testnet expiry in a single automation session, create a resumable runner with explicit next expected timestamp and continuation command. Do not pretend the time-based case passed before it was executable.

## 8. Mainnet canary

Mainnet canary is **not** part of default automated CI. After human authorisation and a separate deployment review: verify token code/decimals, QIE gas, approve a minimal exact QUSDC amount, create a small valid order, test acceptance and rebate path; independently test a minimal failed-refund order. Record before/after balances and transaction receipts. Publish production only if all critical flows reconcile.

The test plan does not imply an external audit. Never put live customer funds at risk merely to meet a deadline.

## 9. CI matrix and success standards

- macOS, Windows, Ubuntu: `npm ci`, typecheck, lint, build, contract unit tests (where supported).
- Ubuntu: Slither, contract static/security jobs and Playwright headless browser.
- CI must not need wallet secrets for local tests. Chain live tests are tagged separately and must be opt-in.
- Any high/critical unresolved security failure blocks financial release. Failed CI is a failure, not a warning to ignore.
- If remote CI cannot run, keep `REMOTE_CI_NOT_RUN` in report; local green is not equivalent.

## 10. Evidence format

Persist machine-readable JSON and human summary (generated only from actual executed results): version, commit, environment, chain, contract, payment token, test ID, run time, status (`PASS`, `FAIL`, `BLOCKED`, `NOT_RUN`), actual command, execution log reference, actual receipts, before/after balance checks and review notes. No fabricated placeholders in `PASS` records.

A release report must name exact unfinished tests, external blockers and one-command continuations.
