# Requirement → proof traceability

**Status legend**

| Status | Meaning |
|---|---|
| TESTED-LOCAL | Automated test passes on the local EVM or in workerd |
| E2E | Playwright test against the local EVM, local Worker and static export |
| BLOCKED | Needs an external prerequisite |
| NOT_RUN | Not yet executed |

Contract tests live in `packages/contracts/test/`, API tests in `apps/api/test/api.test.ts`, E2E specs in `tests/e2e/cotally.spec.ts`, and the local lifecycle in `scripts/local-lifecycle.mjs` (`evidence/local/lifecycle.json`).

## Financial rules (FIN)

| ID | Requirement | Proof | Status |
|---|---|---|---|
| FIN-01 | Terms immutable after creation | `creation.test.ts` "FIN-01 exposes no function that mutates terms"; tiers stored once | TESTED-LOCAL |
| FIN-02 | Token fixed per deployment | `creation.test.ts` zero/code-less token; `paymentToken()` checked by deploy scripts and UI | TESTED-LOCAL |
| FIN-03 | Deposit = base × units | CT-005; fuzz F2; fee-on-transfer rejection | TESTED-LOCAL |
| FIN-04 | No oversubscription or late funding | CT-008, CT-009, lifecycle T-04 | TESTED-LOCAL |
| FIN-05 | Uniform price at close quantity | CT-006/011 tier boundaries; fuzz model comparison | TESTED-LOCAL |
| FIN-06 | Acceptance: merchant only, after close, before deadline | FIN-06 test; acceptance at deadline−1; CT-007 sold-out early accept | TESTED-LOCAL |
| FIN-07 | Merchant ≤ entitlement, once | full lifecycle; `AlreadyClaimed`; fuzz F3/F7 | TESTED-LOCAL |
| FIN-08 | Exact rebate, once | full lifecycle; spec example; E2E rebate claim | TESTED-LOCAL / E2E |
| FIN-09 | Failure refunds without merchant or API | CT-010, failed acceptance; E2E refund; E2E API outage | TESTED-LOCAL / E2E |
| FIN-10 | No admin drain | ABI surface test; no owner | TESTED-LOCAL |
| FIN-11 | No unbounded iteration on claim | gas test (1 vs 40 participants) | TESTED-LOCAL |
| FIN-12 | Cross-order conservation | CT-024; fuzz `totalLiabilities` = Σ outstanding; balance ≥ liabilities | TESTED-LOCAL |

## Metadata and indexing (META, INDEX)

| ID | Requirement | Proof | Status |
|---|---|---|---|
| META-01 | Description integrity | `shared.test.ts` RFC 8785 vectors and pinned hash (cross-checked with `cast keccak`); E2E tampered metadata | TESTED-LOCAL / E2E |
| META-02 | Authenticated writes | API tests: replay, signer mismatch, chain/origin/subject mismatch, expiry, concurrent nonce | TESTED-LOCAL |
| INDEX-01 | Index non-authoritative for claims | E2E "API outage"; receipt `live` vs `indexed` separation | E2E |
| INDEX-02 | Replay idempotency and reorg | API tests: duplicate rescan, reorg rewind, RPC failure, range halving, receipt budget, inconsistency flag | TESTED-LOCAL |

## Wallet, web and platform (WALLET, WEB, FREE, OS)

| ID | Requirement | Proof | Status |
|---|---|---|---|
| WALLET-01 | EIP-1193 / EIP-6963 multi-provider | E2E test wallet via 6963. QIE Wallet connector targets `window.qie`. Real-extension check pending. | E2E (manual QIE Wallet check NOT_RUN) |
| WALLET-02 | No false success | E2E rejected connect, rejected join, wrong network, insufficient balance; `useTxFlow` receipt states | E2E |
| WEB-01 | Static routes directly navigable | E2E landing (all 10 routes return 200); `next build` static export | E2E |
| FREE-01 | No paid infrastructure | Pages, Workers and D1 Free config; no paid SDKs (`package.json`) | Reviewed |
| OS-01 | macOS primary; Win/Ubuntu supported | All local runs on macOS x64; CI matrix committed | macOS PASS; remote CI NOT_RUN |

## Networks, security and submission (NET, SEC, SUB)

| ID | Requirement | Proof | Status |
|---|---|---|---|
| SEC-01 | No open High/Critical | `docs/security/FINDINGS.md`; Slither clean of High/Medium | TESTED-LOCAL (independent review BLOCKED) |
| NET-01 | Testnet receipts verified | `scripts/testnet-lifecycle.mjs` | BLOCKED: key, faucet, RPC reachability |
| NET-02 | Mainnet only with explicit approval | `deploy:mainnet` dry run by default plus authorisation phrase | Implemented |
| NET-03 | Mainnet QUSDC canary | DEPLOYMENT.md canary procedure | NOT_RUN |
| SUB-01 | Honest submission | `docs/submission/*` | Drafted; human review required |

## User stories (US)

| Story | Proof |
|---|---|
| US-01 | E2E create |
| US-02 | E2E checkout content |
| US-03 | E2E approval and join |
| US-04 | Tier tests |
| US-05 | FIN-06 |
| US-06 / US-07 | Lifecycle and E2E |
| US-08 | Refund tests and E2E |
| US-09 | E2E wrong network and errors |
| US-10 | E2E receipt |
| US-11 | E2E API outage |
| US-12 | Disclosures on landing, order, terms and receipt |
| US-13 | Explore with freshness marker |
| US-14 | API profile tests |

US-01…US-12 are covered by local and E2E tests. Live-network proof of every story is **BLOCKED** until Testnet.
