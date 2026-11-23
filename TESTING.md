# Testing

All counts below come from `npm run test:all` on macOS x64 with Node 22.23.1 (`evidence/local/test-results.json`). Local results are not Testnet or Mainnet evidence.

| Layer | Command | What it proves | Result |
|---|---|---|---|
| Contracts: unit, boundary, adversarial | `npm run test:contracts` | Creation validation, exact deadline boundaries (T−1/T), tiers, capacity, acceptance rules, proceeds, rebates, refunds, cancellation, cross-order isolation, unsolicited transfers, max bounds and gas, reentrancy, and fee-on-transfer / false-return / no-return / paused / 18-decimal tokens | 48 passing (36 deterministic + 12 fuzz seeds) |
| Differential fuzz (extended) | `FUZZ_RUNS=60 FUZZ_STEPS=120 FUZZ_SEED=7000 npm run test:contracts` | 7,200 random actions; contract vs independent TS model; invariants F1–F10 after every step; drained to zero liabilities | 60/60 seeds pass, re-run 23 Nov on the current contract (`evidence/local/fuzz-extended.log`) |
| Coverage | `npm run test:coverage` | `CotallyOrders.sol` and `MockQUSDC.sol` | 100% lines and statements |
| Shared | `npm test -w packages/shared` | RFC 8785 vectors, pinned offer hash (cross-checked with Foundry `cast keccak`), schema rejection, bigint money, pricing and status mirrors, auth message binding | 18 passing |
| Chain | `npm test -w packages/chain` | Network identities, manifests never claim fake deployments, event decoding restricted to our contract, receipt-derived order IDs | 4 passing |
| API / indexer (workerd + D1) | `npm test -w apps/api` | Config fail-fast; SIWE replay, expiry, signer, chain, origin and subject mismatch, concurrent nonce; receipt-proven linking; checkpointing, idempotent rescans, reorg rewind, RPC failure, range halving, receipt budget, inconsistency detection; pagination and validation; profile signing; rate limiting | 20 passing |
| Web unit | `npm test -w apps/web` | URL parsing, error mapping, fail-closed Mainnet config (including a substituted token) | 5 passing |
| Local lifecycle (real JSON-RPC) | `npm run test:integration` | T-01 success, T-02 failed minimum, T-03 failed acceptance, 14 adversarial rejections, exact balance reconciliation | 27/27 checks, 20 confirmed transactions (`evidence/local/lifecycle.json`) |
| Mainnet fork (local anvil, real QUSDC) | `npm run rehearse:mainnet-fork` | Same lifecycle against real QUSDC bytecode; QUSDC burn risk demonstrated. Not Testnet, not Mainnet. | 27/27 checks (`evidence/mainnet/fork-rehearsal.json`) |
| E2E (Playwright, Chromium) | `npm run test:e2e` | Every route loads directly; wallet unavailable; rejected connect; merchant create with signed metadata; wrong network and switch; validation; exact approval; rejected and successful join; insufficient balance; refresh; accept, withdraw, rebate; refund; receipt conservation; API outage; tampered metadata; 360 px mobile; keyboard | 13 passing |
| Security | `npm run test:security` | Solhint (0 warnings); Slither 0.11.3 (no High/Medium; 2 Low timestamp by design); npm audit (0 in shipped dependencies) | PASS |

## Wallet test caveat

E2E uses an injected EIP-6963 test provider that forwards to the local Hardhat node. It validates application logic, **not** QIE Wallet compatibility. The real-extension procedure is in `docs/testing/MANUAL_WALLET_CHECKLIST.md` (NOT_RUN).

## Bugs found by tests and fixed

See `docs/security/FINDINGS.md`:

- **F-01:** Slither storage false positive. Fixed by refactoring tier storage.
- **F-10:** stale tier validation in the create form (React Hook Form `watch()` reference).
- **F-11:** dashboard missed orders joined since the last indexer run.

## Not run

- QIE Testnet lifecycle (blocked)
- Mainnet canary
- Remote GitHub Actions
- Real wallet extensions
