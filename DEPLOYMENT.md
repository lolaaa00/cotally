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

## QIE Testnet (not used for the current release)

The owner waived public Testnet on 23 November 2026 because the faucet was offline (`docs/decisions/testnet-waiver.json`); the local Mainnet-fork rehearsal (`npm run rehearse:mainnet-fork`) replaced it. The Testnet tooling still works for future use: set a dedicated `QIE_TESTNET_DEPLOYER_PRIVATE_KEY` in `.env`, fund it at https://www.qie.digital/faucet, then run `npm run deploy:testnet`, `npm run verify:testnet` and `npm run smoke:testnet`. The scripts never print the key.

## Cloudflare (free tier)

Production hosting is covered under "Hosting" in the Mainnet section below. `scripts/deploy-cloudflare.mjs` requires an explicit `COTALLY_ENV` (`production` for Mainnet, `testnet` otherwise), uses an existing `npx wrangler login` session or a scoped API token, finds or (with `--create-d1`) creates the D1 database, applies migrations, deploys the Worker with a random `RATE_LIMIT_SALT` secret, builds the static site, checks the bundle for local configuration and records the real URLs in `evidence/cloudflare/`.

Free-plan budget: the cron runs every 2 minutes (720 runs a day). Each run makes at most about 35 subrequests and a few batched D1 writes. Discovery queries are indexed and capped at 50 rows. The Worker bundle is about 1.1 MB uncompressed.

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

`npm run canary:mainnet` uses three project wallets from `.env`: the deployer as merchant, plus `CANARY_BUYER_1_PRIVATE_KEY` and `CANARY_BUYER_2_PRIVATE_KEY`. Each needs a little QIE for gas, and each buyer needs 0.02 QUSDC. Without flags it prints balances, readiness and the exact `MAINNET_CANARY_AUTHORIZATION` phrase (it binds the contract, the three addresses and a 0.04 QUSDC ceiling). With `--broadcast` and the phrase it runs:

- an accepted order (two buyers, sells out, 0.01 → 0.008, merchant 0.016, rebates 0.002 each),
- a failed-minimum order and a failed-acceptance order with refunds,
- read-only checks that duplicate claims and late acceptance are refused,

then reconciles every QUSDC balance exactly and writes `evidence/mainnet/canary.json`. Only a full PASS sets `canary: "PASS"` in the manifest. Net cost: 0.016 QUSDC moves from the buyers to the merchant wallet (both team wallets), plus gas. The same script passed on a local chain-1990 fork (`evidence/mainnet/canary-fork-rehearsal.json`, `FORK_PASS`; not Mainnet transactions).

### Hosting (Cloudflare free tier)

```bash
COTALLY_ENV=production npm run deploy:api -- --create-d1     # D1 cotally-mainnet + migrations + Worker + random RATE_LIMIT_SALT secret
NEXT_PUBLIC_API_BASE_URL=https://cotally-api-mainnet.<sub>.workers.dev COTALLY_ENV=production npm run deploy:pages
```

Auth is an existing `npx wrangler login` session or a scoped API token. Production refuses to run without a receipt-verified Mainnet manifest or from a dirty tree. The production build hides Testnet and local chains. Checkout is enabled only when the manifest says `canary: "PASS"`; before that the site is a read-only Mainnet preview. Redeploying Pages with checkout disabled is the UI rollback; it never affects funds or claims, which stay available directly on the contract.

The production build's `connect-src` is generated by `scripts/lib/csp.mjs` from the exact origins the app uses (the Mainnet RPC and its two fallbacks, and the API) and the deploy fails if `_headers` does not contain exactly one `connect-src`.

Before promoting a frontend release, check a preview deployment of the same build: the CSP header, `/status` (RPC, contract, API, indexer, capacity), Explore, an order, a receipt, and the browser console. The API only accepts requests from `ALLOWED_FRONTEND_ORIGIN`, so a preview origin must be added there for its API calls to work. Pages and Workers keep previous deployments for rollback.

There is no rollback for an immutable contract.
