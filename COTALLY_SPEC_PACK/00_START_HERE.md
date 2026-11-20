# COTALLY | Agent specification pack

**Version:** 1.0 | **Issued:** 18 November 2026 | **Status:** pre-implementation specification | **Primary platform:** macOS + Windows + Ubuntu | **Target:** QIE Hackathon 3.0

## Purpose

This pack accompanies the previously supplied **COTALLY master one-shot prompt**. It is intended for Cursor Agent, Codex, Windsurf or another coding agent with terminal and file access. It is a build specification, not evidence that COTALLY has been implemented, tested or deployed.

## Ingest order and precedence

1. Read **`13_AGENT_OVERRIDE_MAC.md` first**. It is an explicit amendment to the earlier Windows-first mega prompt and supersedes any conflicting instructions in it.
2. Read this index and `01_PRD.md` through `12_ACCEPTANCE_RELEASE_GATES.md`.
3. Read `14_VERIFIED_REFERENCES.md`, and re-check critical public infrastructure information during implementation.
4. Read `15_CURSOR_HANDOFF.md` for the short agent-start message, then execute the original mega prompt, as amended by these documents, directly against the repository.

Precedence for conflicts: (1) real-world safety, platform terms and chain reality; (2) `13_AGENT_OVERRIDE_MAC.md`; (3) security and financial invariants in `03_CONTRACT_SPEC.md` and `05_SECURITY_THREAT_MODEL.md`; (4) `12_ACCEPTANCE_RELEASE_GATES.md`; (5) PRD/TRD/architecture and the rest of this pack; (6) original mega prompt. **Do not silently resolve a contract-level disagreement**: document it, select the safer rule where possible, and add a regression test. External funds and Mainnet broadcasts require authorisation.

## Documents

| File | Role |
|---|---|
| `01_PRD.md` | User problem, personas, journeys, scope, business rules, product acceptance |
| `02_TRD.md` | End-to-end technology requirements, architecture constraints, non-functional requirements |
| `03_CONTRACT_SPEC.md` | Exact order state machine, pricing, functions, events, invariants and acceptance |
| `04_API_DATA_INDEXER.md` | Metadata integrity, database, API, signed authentication, indexing and degraded operation |
| `05_SECURITY_THREAT_MODEL.md` | Attack surface, controls, adversarial scenarios, deployment risk and residual disclosures |
| `06_TEST_PLAN.md` | Local, property, browser, Testnet and Mainnet verification matrix |
| `07_DEVOPS_RELEASE_RUNBOOK.md` | npm workspace, GitHub Actions, Cloudflare Free, chain deployments, rollback limits |
| `08_MACOS_CROSS_PLATFORM_SETUP.md` | Mac setup and cross-platform developer requirements; no Windows-only dependency |
| `09_UX_DESIGN_SYSTEM.md` | Pages, states, responsiveness, error interactions and accessibility |
| `10_ORIGINALITY_BUSINESS.md` | Competitors, differentiators, commercial validation and truthful traction |
| `11_SUBMISSION_PLAN.md` | QIE Hackathon 3.0 evidence, demo, judging and schedule |
| `12_ACCEPTANCE_RELEASE_GATES.md` | Traceable go/no-go conditions and release statuses |
| `13_AGENT_OVERRIDE_MAC.md` | Highest-priority addendum for the original mega prompt |
| `14_VERIFIED_REFERENCES.md` | Authoritative URLs and facts checked when preparing the pack |
| `15_CURSOR_HANDOFF.md` | Short agent-start message and recommended Cursor workflow on macOS |

## Frozen decisions

- **Product:** Merchant-committed group purchase offers with unit-price tiers, pull-based merchant proceeds, individual rebates and independent refunds. Not a generic split-payment app.
- **Operating systems:** macOS first for the executing developer; Windows and Ubuntu supported; no mandatory Docker, WSL, Windows PowerShell or Homebrew-specific workflow.
- **Package management:** Node.js >=22.13.0 and **npm workspaces** using `package-lock.json`, `npm ci`, npm scripts.
- **Web:** Next.js App Router + TypeScript, `output: 'export'`, Tailwind + shadcn/ui, wagmi + viem, client-side injected EIP-1193 wallets.
- **Hosting:** Cloudflare Pages Free for static web (`out/`), Cloudflare Workers Free/Hono for API/indexer, D1 Free for off-chain metadata and event cache. No paywall, managed wallet or backend payment authority.
- **Contracts:** Solidity 0.8.x, Hardhat 3, OpenZeppelin 5.x; one non-upgradeable escrow contract and a Testnet-only 6-decimal mock token.
- **Payment:** Exact QUSDC address on Mainnet; mock ERC-20 on Testnet. No native-QIE order deposits in version 1; native QIE pays transaction gas.
- **QIE Testnet:** Chain 1983; **Mainnet:** chain 1990. No Mainnet deployment without explicit approval.
- **Financial rules:** The deposited price is the offer's base price × quantity. Final *uniform* per-unit price depends on total committed units when funding closes. Funds leave only through separately claimed merchant proceeds or buyer rebates/refunds.
- **Initial release:** Single-token, single-merchant offers, no delivery oracle, no fiat, no platform fees, no privileged withdrawal, no proxies, no admin override of buyer claims.
- **Budget:** Target $0 recurring infrastructure within published hobby/free limits; actual chain gas, QUSDC and external professional audits are not free.

## Mandatory non-claims

Do not imply that (1) Testnet mock token transactions prove real QUSDC transfers, (2) automated tests constitute an independent audit, (3) an accepted on-chain order proves physical or digital fulfilment, (4) wallet counts equal unique customers, (5) an API's indexed state supersedes on-chain state, or (6) the product is Mainnet-ready until the required evidence exists.

## First agent actions

1. Inspect repository, OS, installed tools, status of Git changes and official docs.
2. Generate a requirements-to-tests traceability matrix from this pack.
3. Implement financial contract and local tests first; do not start from marketing screens.
4. Build and integrate every other layer; validate locally and on funded, authorised Testnet if possible.
5. Deliver a factual release report and precise continuation commands for any missing external credentials, funding or approvals.

The deadline published by QIE is **30 November 2026 at 23:59 CET**, the same UTC offset as **23:59 WAT** on that date. Verify the live submission portal before final release.
