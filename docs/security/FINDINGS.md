# Security findings register

Scope: `packages/contracts/contracts/CotallyOrders.sol`, `MockQUSDC.sol`, the Worker API and the frontend transaction flows. Reviewer: the automated toolchain plus the build engineer's manual review. **This is not an independent audit.** An open Critical or High finding blocks Mainnet (`scripts/prepare-mainnet.mjs` parses the table below).

| ID | Severity | Area | Finding | Status | Evidence |
|---|---|---|---|---|---|
| F-01 | High | Slither `uninitialized-state` on `_tiers` | The first Slither run flagged `_tiers` as never initialised. It is a false positive caused by writes through a `mapping → array` storage pointer and `push`. Storage was changed to `mapping(orderId => mapping(index => Tier))` with explicit assignment and the existing `tierCount`, which reads more simply. | Resolved | A fresh Slither run reports no High or Medium findings (`evidence/local/security.json`). 48 contract tests and 100% line coverage pass after the change. |
| F-02 | Low | `timestamp` (Slither) | Deadlines compare against `block.timestamp`. | Accepted (by design) | Windows are 60 s or longer. Measured QIE block time is about 3.5 s, so validator skew is immaterial. Boundary tests cover T−1, T and T+1. |
| F-03 | Info | Assembly / pragma | Inline assembly and floating pragmas appear only inside OpenZeppelin 5.6.1. | Accepted | Contracts pin solc 0.8.28 exactly. |
| F-04 | High | Token dependency | Verified QUSDC source lets any `VAULT_ROLE` holder `burn(from, amount)` from **any** address without allowance, and a single EOA admin (`0xe1ac…8D28`) can grant that role. Burning COTALLY's balance makes refunds, rebates and proceeds unpayable. COTALLY cannot prevent or detect-and-halt this. There is no pause or freeze function (earlier wording was wrong). | Accepted by owner, NOT fixed | Demonstrated on a local Mainnet fork: pool 20 → 0 QUSDC, buyer refund reverts (`evidence/mainnet/fork-rehearsal.json`). Cannot be fixed in COTALLY. Owner decision: `docs/decisions/F-04-risk-acceptance.json`. Disclosed on the home page, terms and Mainnet checkout. |
| F-05 | Medium | Off-chain delivery | A merchant can accept, withdraw and never deliver. | Accepted residual risk (disclosed) | Out of scope for v1. Shown on every order, receipt and the terms page. |
| F-06 | Low | Unsolicited transfers | Tokens sent directly to the contract are permanently locked, because there is no sweep. | Accepted | Test CT-025. The surplus never inflates entitlements. |
| F-07 | Low | Zero rebate | When no tier is reached, `claimRebate` reverts `NothingToClaim` instead of marking the position claimed. | Accepted (documented behaviour) | Test CT-016. Views return 0. |
| F-08 | Low | Indexer | Metric `SUM()` over amounts uses SQLite 64-bit integers, which overflow above about 9.2e12 tokens. | Accepted | Display-only. Financial reads come from the chain. |
| F-09 | Info | Dev dependencies | `npm audit` reports 7 high and 3 moderate advisories, all in dev-only tooling (Hardhat's nested `zod`, `glob`/`minimatch` under solhint). There are 0 in shipped dependencies. | Accepted for dev, monitor | `evidence/local/security.json` `productionDependencies` = 0 |
| F-10 | Medium | UI (found by E2E) | The create form used React Hook Form `watch()` inside `useMemo`, so tier validation went stale and showed invalid tiers as valid. The contract would still have reverted, but the review screen misled. | Resolved | Switched to `useWatch` with per-render computation. E2E "merchant creates an offer" asserts the error. |
| F-11 | Low | UI (found by E2E) | The dashboard trusted a fresh indexer list and missed orders joined since the last cron run. | Resolved | The list is now unioned with a direct chain scan from the indexer's last block. E2E "failed minimum … dashboard". |

## Manual review notes (CotallyOrders)

- **Access control.** Only `acceptOrder` and `cancelOrder` check `msg.sender == merchant`. Claims are bound to `msg.sender` (buyers) or the immutable `payoutRecipient`.
- **External calls.** The only external calls go to the immutable `paymentToken` through SafeERC20. Joins write state only after an exact balance delta. Claims set their flag before transferring. All four mutating money paths are `nonReentrant`, and reentrancy tests confirm `ReentrancyGuardReentrantCall`.
- **DoS.** No loop runs over buyers. The only loops cover tiers, which are bounded at 8. Claim gas is independent of the number of participants (test FIN-11).
- **Arithmetic.** Units are capped at 10,000 and price at 1e18, so the product fits easily in uint256. Rebates cannot underflow because `deposited = units × base ≥ units × clearing`.
- **State machine.** Status is derived rather than stored, so contradictory states cannot exist. `accepted` and `cancelled` are terminal. The two failure states are monotone in time.
- **Frontend.** Approvals are exact rather than unlimited. Order state is re-read and the call simulated before each signature. Wrong-chain writes are blocked. Success requires a status-1 receipt.
