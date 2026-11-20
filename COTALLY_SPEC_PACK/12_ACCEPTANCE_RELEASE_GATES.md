# Acceptance Criteria, Traceability and Release Gates

**Purpose:** objective deliverables for the coding agent and human release owner | **Date:** 18 November 2026

## 1. Evidence principle

A feature can be **IMPLEMENTED** without being **TESTED**, **TESTED LOCALLY** without being **TESTNET VERIFIED**, and **TESTNET VERIFIED** without being **MAINNET VERIFIED**. Never collapse these labels. Required evidence includes commands, timestamps, exit codes, deterministic test output, successful chain receipts and relevant post-state. Avoid fabricated hashes, fabricated 'passed' results or screenshots made to look live.

## 2. Requirement-to-proof traceability

| ID | Critical requirement | Source | Minimum proof |
|---|---|---|---|
| FIN-01 | Merchant cannot alter offer terms after creation | PRD, Contract | Immutable hashes, contract tests, negative cases |
| FIN-02 | Contract payment token fixed per deployment | TRD, Contract | Constructor tests, deployment manifest |
| FIN-03 | Buyer deposit exactly base price × units | Contract | Integer/base-unit tests and balance delta checks |
| FIN-04 | No oversubscription or late funding | Contract | Exact capacity and deadline regression tests |
| FIN-05 | Uniform price chosen at correct close quantity | Contract | Tier boundary table, fuzz-model comparison |
| FIN-06 | Acceptance only by merchant, after close, before deadline | Contract | Authorisation, time boundary and early-max tests |
| FIN-07 | Merchant claim never exceeds entitlement | Contract | Conservation invariant, repeated claim revert |
| FIN-08 | Individual rebate exact and once | Contract | Buyer property tests and real Testnet receipts |
| FIN-09 | Failure funds refundable without merchant/API | Contract, UX | Min-fail and acceptance-expiry refunds |
| FIN-10 | No admin drains user funds | Contract, Threat Model | Source inspection, access control tests |
| FIN-11 | No iteration over unbounded buyer positions on claim | Contract | Gas/concurrency test and source review |
| FIN-12 | Cross-order token liabilities conserved | Contract | Stateful multi-order invariant tests |
| META-01 | Committed description integrity | API, UX | Hash vectors and mismatch UI test |
| META-02 | Authenticated merchant metadata writes | API | Nonce replay, wrong signer, expiry tests |
| INDEX-01 | Indexed data non-authoritative for claims | API, UX | API-offline direct-wallet claim E2E |
| INDEX-02 | Logs replay/idempotency and block reorg handling | API | D1 migrations and fake-RPC block replay tests |
| WALLET-01 | Injected EIP-1193 multi-provider wallet support | TRD, UX | Browser integration and manual QIE Wallet check |
| WALLET-02 | Failures and pending tx never presented as success | UX | Revert/rejection/replacement and receipt tests |
| WEB-01 | Static Next.js deploy, all routes directly navigable | TRD, UX | `npm run build`, static host smoke tests |
| FREE-01 | No mandatory paid infrastructure | TRD, Runbook | Full local boot, Cloudflare configuration review |
| OS-01 | macOS primary; Windows/Ubuntu supported | Mac override | npm build/test on host + three-OS CI matrix |
| SEC-01 | No high/critical unresolved fund-safety issue | Threat Model | Triage report and independent human review |
| NET-01 | QIE Testnet chain ID, actual receipts verified | Test Plan | Real chain logs, matching contract state |
| NET-02 | Mainnet deploy only via explicit approval | Runbook | Manual guard and blocked default command |
| NET-03 | Mainnet production QUSDC canary verified | Test Plan | Real small-value token transfers and reconciliations |
| SUB-01 | Honest complete hackathon submission | Submission | Functional URL, contract address, repo, demo, human review |

The agent must expand this into `docs/TRACEABILITY.md`, linking each item to concrete tests, file paths and evidence artifacts. Missing proofs must be marked `NOT_RUN` or `BLOCKED` with reasons.

## 3. Release states

| State | Mandatory conditions | May be claimed when... |
|---|---|---|
| `BLOCKED` | Any required earlier gate unfulfilled | The exact issue, owner and resume command documented |
| `LOCAL_READY` | Compile, lint, typecheck, local unit/property/API/integration checks and frontend build pass | Exit codes and artifacts present |
| `TESTNET_READY` | Deployment/verification scripts and correct Testnet config exist; signer/faucet may be missing | Local checks passed, but not live chain-tested |
| `TESTNET_VERIFIED` | Funded real Testnet deployment, success/failed-min/failed-acceptance claims, balance reconciliation and receipts | Actual chain evidence checked |
| `MAINNET_CANDIDATE` | Prior Testnet gate, financial security review, immutable source/config audit and explicit deployment readiness | No unresolved high/critical release blocker |
| `MAINNET_VERIFIED` | Approved Mainnet deploy, source verification, real QUSDC canary for settlement and refund, reconciled receipts | Actual chain 1990 evidence exists |
| `SUBMISSION_READY` | Public production site, verified Mainnet contract, repo, demo and disclosure pack all correct | Reviewer can independently reproduce claims |

Status is not an ordered integer; it is a set of evidence-based predicates. `BLOCKED` may coexist with otherwise completed earlier stages (e.g. `LOCAL_READY` achieved but Mainnet blocked). Emit structured `achieved[]`, `blocked[]`, `not_run[]` fields.

## 4. Explicit deployment and safety gates

### Gate A — Local completeness

- [ ] Source builds on executing macOS host, all npm scripts are real and portable.
- [ ] Contract local tests, property tests and attacker simulations pass.
- [ ] Metadata signature and integrity tests pass.
- [ ] D1 local migrations and indexer replay tests pass.
- [ ] Static Next output exists, direct routes work, no fake transaction success.
- [ ] Docs and command examples match real project code.

### Gate B — Testnet proof

- [ ] RPC chain 1983 and gas-funded signer independently verified.
- [ ] MockQUSDC six decimals deployed Testnet, separate from real Mainnet token.
- [ ] Financial contract Testnet deployment confirmed and source verified or exact blocker recorded.
- [ ] Real buy/accept/merchant claim/buyer rebate balances reconcile.
- [ ] Real failed-minimum and missed-acceptance refunds reconcile.
- [ ] Wrong signer, repeated claim and wrong network paths rejected.
- [ ] All transactions and contract addresses referenced by real explorer links.

### Gate C — Mainnet candidacy

- [ ] Critical/high contract defects resolved; security reviewer signs off code and source commit.
- [ ] Production QUSDC contract, decimals, transfer and administrative assumptions reviewed.
- [ ] Mainnet 1990 RPC, code, gas estimates and verified constructor arguments checked.
- [ ] Production frontend/API locked to exact verified contract address and chain.
- [ ] No test-only mints, mocks, unguarded upgrade logic or backend spending authority.
- [ ] Human explicitly authorises **specific** Mainnet deployment, with risk/fund budget.

### Gate D — Production and submission

- [ ] Mainnet contract deployed with successful receipt; actual deployed code verified.
- [ ] Real low-value Mainnet canary includes accepted-order and refund paths.
- [ ] Live site and API can be accessed by independent reviewer and claim direct-chain fallback works.
- [ ] Production environment passes smoke tests and is not routing to Testnet addresses.
- [ ] Independent merchant/QA wallet activity is reported accurately.
- [ ] Hackathon entry meets official rules, fields and demonstrable human contribution.

If any high-risk financial test fails, stop Mainnet deployment. An agent may provide a partial working codebase and a complete blocker report; it must **not** override safety to satisfy a deadline.

## 5. Machine-readable blocker format

Write `evidence/release-status.json` with a structure analogous to:

```json
{
  "specVersion": "1.0",
  "sourceCommit": null,
  "achieved": ["LOCAL_READY"],
  "blocked": [
    {
      "gate": "TESTNET_VERIFIED",
      "reason": "No authorised funded testnet signer",
      "missing": ["QIE_TESTNET_DEPLOYER_PRIVATE_KEY", "faucet test QIE"],
      "resumeCommand": "npm run deploy:testnet",
      "proofRequired": "successful chain-1983 receipts and balance reconciliations"
    }
  ],
  "notRun": ["mainnet_deploy", "mainnet_canary"]
}
```

This is a **schema example**, not a claim that local tests passed. Real emitted reports must reflect actual outcomes and should validate against a Zod or JSON Schema definition.

## 6. Agent final response template

Return: source location, committed revision, exact build/test counts, local browser and D1 status, security findings, Testnet deployment/receipt statuses, Mainnet preflight, Cloudflare/GitHub CI outcomes, real URLs only, omitted functionality, and each unresolved blocker with a precise next command. An empty or fabricated evidence folder is a release failure, not a success.
