# Deployment

Release order is mandatory: **local → QIE Testnet 1983 → security gate → explicitly authorised QIE Mainnet 1990 → canary → public checkout.**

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

```bash
MAINNET_DEPLOYER_ADDRESS=0x... npm run prepare:mainnet   # read-only: chain, QUSDC code/decimals, gas estimate, findings, Testnet evidence
npm run deploy:mainnet                                   # dry run; prints the exact authorisation phrase
```

Broadcasting additionally requires:

- `--broadcast`
- `QIE_MAINNET_DEPLOYER_PRIVATE_KEY` for that single invocation (a fresh, dedicated deployer)
- a clean tree
- readiness `MAINNET_CANDIDATE`
- `MAINNET_DEPLOY_AUTHORIZATION` equal to `I AUTHORISE COTALLY MAINNET DEPLOYMENT chain=1990 token=0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5 signer=<address> commit=<sha>`

The constructor argument is the official QUSDC only. MockQUSDC is never deployed to 1990.

### Mainnet canary (own funds, after deployment)

1. Verify the source: `node scripts/verify-testnet.mjs --mainnet`.
2. Build the frontend with `NEXT_PUBLIC_MAINNET_ORDERS_ADDRESS` set and `NEXT_PUBLIC_MAINNET_CHECKOUT_ENABLED=false`. Run it locally.
3. Accepted-order path: create a 1 to 2 unit order priced at 0.10 QUSDC with one tier. Join it from two of your own wallets until it sells out, accept, withdraw the proceeds, then claim the rebates.
4. Failed-order path: create a second order and join it below the minimum. After the deadline, claim the refund.
5. Record every transaction hash plus the before and after QUSDC balances in `evidence/mainnet/canary.json`. Set `canary: "PASS"` in the manifest **only** if every balance reconciles exactly.
6. Only then deploy production Pages with `COTALLY_ENV=production`. The script refuses unless the canary is PASS.

There is no rollback for an immutable contract. A frontend rollback changes only the UI.
