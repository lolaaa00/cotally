# DevOps, Hosting and Deployment Runbook

**Target:** macOS-operated development, Windows/Ubuntu parity, free-tier Cloudflare host, QIE Testnet-first financial release.

## 1. Repository layout

```text
cotally/
  apps/web/                 # Next.js static-export frontend
  apps/api/                 # Hono Cloudflare Worker, cron and D1 bindings
  packages/contracts/       # Solidity, Hardhat 3, tests, deployment scripts
  packages/chain/           # ABIs, network config and checked deployments
  packages/shared/          # Zod/types/metadata hash and money format
  database/migrations/      # Cloudflare D1 SQL
  tests/e2e/                # Playwright
  scripts/                  # node .mjs cross-platform toolchain
  docs/                     # this specification pack and generated reports
  evidence/                 # generated only from actual checks
  .github/workflows/
  package.json
  package-lock.json
  .env.example
```

Use npm workspaces. All claimed scripts need actual implementations and useful failure messages; do not create inert script names simply to satisfy documentation.

## 2. Local boot sequence

Run `node --version`, `npm --version`, `git --version`; verify required Node >=22.13.0. Run `npm ci` for existing lockfile or initial `npm install` only during initial dependency locking. Run `npm run setup:check`, `npm run build`, `npm run typecheck`, `npm run lint`, `npm run test:contracts` and `npm run test`. Start a local Hardhat node or use Hardhat's ephemeral network; start local Wrangler Worker with local D1. Run the Next.js app in dev mode and Playwright E2E. No production wallet necessary.

**No shell assumptions:** avoid POSIX/GNU commands in npm scripts, as well as PowerShell-only syntax. Use Node scripts for wiping build outputs, copying files, environment generation and process orchestration. Offer `npm run setup:env` to create ignored sample env files safely; do not overwrite existing secrets.

## 3. Testnet runbook

1. Verify `eth_chainId = 1983` from the selected RPC; fallback only among documented QIE Testnet RPCs.
2. Read authorised local Testnet signer and assert expected address; never echo secret.
3. Check faucet/funding and gas estimate; fail gracefully when insufficient funds.
4. Deploy MockQUSDC, verify decimals=6 and mint only test balances.
5. Deploy CotallyOrders pointing at the test token; wait for status-1 receipts and nonempty bytecode.
6. Persist per-environment contract address, tx hash, block, source commit, compiler settings, immutable args and ABI hash.
7. Attempt source verification through actually supported explorer mechanism; distinguish unverified code from verified source.
8. Run real Testnet lifecycle suite with bounded low-value mock amounts. Persist block times and receipts.
9. Deploy static frontend/Worker Testnet configuration after obtaining optional Cloudflare credentials, or leave exact commands if unavailable.
10. Do not call Testnet end-to-end complete until real transactions and post-state reconciliation pass.

## 4. Cloudflare Pages Free

Next.js App Router must use `output: 'export'`; route shells for `/order?id=` and `/receipt?id=` must build without server rendering. Use `npm run build` in the web workspace and verify `apps/web/out/` exists. Configure Cloudflare Pages build root/output correctly for npm workspaces (a workspace-level build command may be `npm run build --workspace=apps/web`; test relative path in the actual repository). Default domain is `*.pages.dev` and does not require purchasing a custom domain.

Cloudflare documentation supports static export to Pages. For a full-stack Next.js deployment, its recommended Workers path differs; do not inadvertently turn this static app into an unsupported SSR build just to use App Router.

## 5. Cloudflare Worker and D1 Free

Configure separate environments for local, staging/Testnet and production/Mainnet. Bind a D1 DB via Wrangler and keep schema migrations under version control. API handles metadata/signed writes and indexed chain logs, no user custody. Scheduled indexer must process bounded logs and save cursor only after successful D1 commit. Prefer one small batch per cron invocation. Public metrics queries need caching and indexes to stay within D1 read limits.

Free tiers enforce hard quotas; Worker and D1 may fail when exhausted. Test and document fail-open *for claims* by reading the chain directly. No assumption of unlimited free traffic. Deploy API and D1 before turning on production discovery; an API failure must not change financial entitlements.

## 6. GitHub CI

Recommended jobs:

- `quality`: matrix `macos-latest`, `windows-latest`, `ubuntu-latest`; Node 22, `npm ci`, lint, typecheck, unit tests, static-export build.
- `contract`: Ubuntu; Hardhat tests, coverage, Slither and Solhint; compile/build manifest.
- `e2e`: Ubuntu; Playwright browser install, local ephemeral chain/backend, E2E screenshots/logs.
- `release-preflight`: dry-run validation, manifest/schema checks, no wallet secrets.

Do not enable Mainnet deploy in ordinary CI or as a push-triggered action. Pin action versions/minimal permissions. GitHub Free hosted runner limits must be verified; no paid macOS runner promise. Avoid `npm install` in CI when a lockfile exists.

## 7. Mainnet preflight and release

**Gated human process, not automatic completion.**

1. Review source commit, contract security findings, unit/property/E2E/Testnet evidence.
2. Verify chain 1990 and *exact* official QUSDC code/metadata at `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5` (6 decimals).
3. Estimate Mainnet deployment gas and transaction requirements using current RPC; no guarantee of zero gas.
4. Review final immutable args/token address and deployment signer. Recompile deterministic source with pinned settings.
5. Require explicit approval of chain, contract, token, signer and spend cap. Prefer an interactive locally controlled signer.
6. Broadcast deployment and wait for an actual successful receipt and bytecode check.
7. Verify explorer source where supported; record deployment hash, block, ABI and source commit.
8. Run low-value *own funds* canary including successful rebate and failed refund paths. Confirm before/after balances and precise token transfers.
9. Switch frontend to Mainnet addresses only after canary pass; clearly show addresses, risks, token and chain.
10. Check production Cloudflare quotas, API health, indexer cursor and live financial withdrawal UI.

There is no atomic rollback for an immutable deployed financial contract. A frontend revert or rollback changes user interface only, not funds held by a deployed contract. A material issue should prevent new onboarding and trigger an incident response; do not claim to reverse confirmed chain transactions.

## 8. Deployment manifest schema

```json
{
  "environment": "testnet | mainnet",
  "chainId": 1983,
  "contractAddress": "ACTUAL_VERIFIED_ADDRESS_ONLY",
  "paymentToken": "ACTUAL_VERIFIED_ADDRESS_ONLY",
  "deploymentTransaction": "ACTUAL_HASH_ONLY",
  "deploymentBlock": null,
  "sourceCommit": "ACTUAL_GIT_SHA_ONLY",
  "compilerVersion": "PINNED_VERSION",
  "bytecodeHash": "ACTUAL_COMPUTED_HASH_ONLY",
  "sourceVerification": "VERIFIED | NOT_VERIFIED | BLOCKED",
  "canary": "NOT_RUN | PASS | FAIL | BLOCKED"
}
```

The example is a **schema illustration**, not deployment evidence; generator must not save dummy addresses/hashes as facts.

## 9. Final commands and hand-off

Provide real working npm commands for `setup:check`, local dev, all tests, D1 migration, API deployment, Pages deployment, Testnet deployment + smoke, Mainnet dry-run/preflight, authorised Mainnet deployment, source verification and release report. Each script must run on macOS without a PowerShell dependency. Unknown/cloud actions should fail with exact required variable, permission and continuation command.
