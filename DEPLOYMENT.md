# Deployment

Release order: **local → local Mainnet-fork rehearsal (the owner waived public Testnet on 2026-11-23, `docs/decisions/testnet-waiver.json`) → review record or owner waiver → owner-approved exposure caps → explicitly authorised QIE Mainnet 1990 → source verification → own-funds canary → public checkout.**

## Local (no accounts needed)

```bash
nvm use            # Node 22.23.1 (.nvmrc); any Node >= 22.13 works
npm ci
npm run build
npm run dev        # Hardhat node :8545 + contracts + local D1/Worker :8787 + Next dev :3000
```

`npm run test:integration` runs the full financial lifecycle on an isolated node.

> Dependency changes: npm 10.9 crashes resolving this workspace's peer graph (`Cannot read properties of null (reading 'edgesOut')`). Use `npx npm@11 install`. `npm ci` on npm 10 works with the committed lockfile. Approved install scripts: `esbuild`, `workerd`.

## QIE Testnet

1. Create a **new** wallet used only for Testnet. Copy `.env.example` to `.env` (`npm run setup:env`) and set `QIE_TESTNET_DEPLOYER_PRIVATE_KEY`.
2. Fund the wallet at https://www.qie.digital/faucet (roughly 0.1 QIE covers the deployment plus the lifecycle top-ups).
3. Run:

```bash
npm run deploy:testnet   # checks chain 1983, balance and gas; deploys MockQUSDC + CotallyOrders; verifies code and paymentToken(); writes manifests
npm run verify:testnet   # Blockscout v7 standard-JSON verification at testnet.qie.digital
npm run smoke:testnet    # 3 lifecycles + adversarial checks with derived wallets, real waits (~5 min), balance reconciliation
npm run preflight && npm run release:report
```

Evidence lands in `evidence/testnet/` and `packages/chain/deployments/testnet.json`. The scripts never print the key. Auxiliary buyer wallets are derived from the deployer key in memory and never written to disk.

## Cloudflare (Free plan)

**Worker + D1**

```bash
npx wrangler login                      # or set CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID
npx wrangler d1 create cotally-testnet  # copy database_id into .env as CLOUDFLARE_D1_DATABASE_ID
npm run deploy:api                      # applies migrations remotely, deploys with the Testnet contract address from the manifest
```

Set `RATE_LIMIT_SALT` as a Worker secret with `npx wrangler secret put RATE_LIMIT_SALT --env testnet`.

**Pages**

```bash
NEXT_PUBLIC_API_BASE_URL=https://cotally-api-testnet.<subdomain>.workers.dev npm run deploy:pages
```

GitHub-connected Pages alternative:

- Build command: `npm ci && npm run build --workspace=packages/contracts && npm run build --workspace=packages/shared && npm run build --workspace=packages/chain && npm run build --workspace=apps/web`
- Output directory: `apps/web/out`
- Environment: `NODE_VERSION=22`, plus the `NEXT_PUBLIC_*` values from `apps/web/.env.example`

Free-plan budget: the cron runs every 2 minutes (720 runs/day). Each run makes ≤ ~35 subrequests and a small number of D1 batched writes. Discovery queries are indexed and capped at 50 rows. The Worker bundle is about 1.1 MB uncompressed.

## Mainnet (gated, never automatic)

Everything below runs on the owner's machine. The deployer key lives only in the git-ignored `.env`; no step prints it.

1. **Decisions recorded in the repo.** `docs/decisions/exposure-caps.json` must be `APPROVED` (the caps are immutable constructor arguments) and `docs/decisions/independent-review.json` must be `SIGNED_OFF` or `WAIVED` in the owner's own words. A waiver is reported everywhere as "no independent security review".
2. **Read-only checks.** `npm run prepare:mainnet` (chain 1990, QUSDC code and decimals, compiler settings, gas estimate with the real constructor arguments, deployer balance, clean commit, local gate, findings, review and caps). `npm run deploy:mainnet` without flags is a dry run that prints the exact phrase.
3. **Broadcast.** From a clean tree:

```bash
MAINNET_DEPLOY_AUTHORIZATION='I AUTHORISE COTALLY MAINNET DEPLOYMENT chain=1990 token=0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5 maxOrderDeposit=<caps> maxTotalLiabilities=<caps> signer=<address> commit=<sha>' npm run deploy:mainnet -- --broadcast
```

The script writes the transaction hash to `evidence/mainnet/deploy-broadcast.json` immediately, waits for the receipt, checks bytecode, `paymentToken()`, both caps and zero liabilities, then writes `packages/chain/deployments/mainnet.json`. If it stops after broadcasting, reconcile that hash; do not deploy again.

4. **Source verification.** `node scripts/verify-testnet.mjs --mainnet` (Blockscout standard-JSON at mainnet.qie.digital).

### Mainnet canary (own funds, team-operated)

`npm run canary:mainnet` uses three project wallets from `.env`: the deployer as merchant, plus `CANARY_BUYER_1_PRIVATE_KEY` and `CANARY_BUYER_2_PRIVATE_KEY`. Each needs a little QIE for gas, and each buyer needs 0.20 QUSDC. Without flags it prints balances, readiness and the exact `MAINNET_CANARY_AUTHORIZATION` phrase (it binds the contract, the three addresses and a 0.40 QUSDC ceiling). With `--broadcast` and the phrase it runs:

- an accepted order (two buyers, sells out, 0.10 → 0.08, merchant 0.16, rebates 0.02 each),
- a failed-minimum order and a failed-acceptance order with refunds,
- read-only checks that duplicate claims and late acceptance are refused,

then reconciles every QUSDC balance exactly and writes `evidence/mainnet/canary.json`. Only a full PASS sets `canary: "PASS"` in the manifest. Net cost: about 0.16 QUSDC moves from the buyers to the merchant wallet (both team wallets), plus gas. The same script passed on a local chain-1990 fork (`evidence/mainnet/canary-fork-rehearsal.json`, `FORK_PASS`; not Mainnet transactions).

### Hosting (Cloudflare free tier)

```bash
COTALLY_ENV=production npm run deploy:api -- --create-d1     # D1 cotally-mainnet + migrations + Worker + random RATE_LIMIT_SALT secret
NEXT_PUBLIC_API_BASE_URL=https://cotally-api-mainnet.<sub>.workers.dev COTALLY_ENV=production npm run deploy:pages
```

Auth is an existing `npx wrangler login` session or a scoped API token. Production refuses to run without a receipt-verified Mainnet manifest or from a dirty tree. The production build hides Testnet and local chains. Checkout is enabled only when the manifest says `canary: "PASS"`; before that the site is a read-only Mainnet preview. Redeploying Pages with checkout disabled is the UI rollback; it never affects funds or claims, which stay available directly on the contract.

There is no rollback for an immutable contract.
