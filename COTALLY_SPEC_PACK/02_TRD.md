# Technical Requirements Document (TRD)

**Product:** COTALLY | **Version:** 1.0 | **Status:** Normative engineering baseline | **Date:** 18 November 2026

## 1. System objective

Implement a small but complete EVM merchant group-order system on QIE with an immutable, non-upgradeable financial contract, signed-off-chain metadata, trust-minimised buyer and merchant UX, a read-only Cloudflare backend, reproducible cross-platform builds and evidence-driven releases. Production must target free/hobby infrastructure without misrepresenting Mainnet token, gas or external audit costs as free.

## 2. Hard requirements

| Area | Decision / measurable requirement |
|---|---|
| OS | macOS as executing developer's platform; Windows/Ubuntu compatible; no platform-specific runtime script assumptions |
| Runtime | Node.js >=22.13.0, npm, committed `package-lock.json`, reproducible `npm ci` |
| Monorepo | npm workspaces: `apps/web`, `apps/api`, `packages/contracts`, `packages/chain`, `packages/shared`, `database`, `tests`, `scripts` |
| Frontend | Next.js App Router + TS strict, static export `out/`, Tailwind, shadcn/ui, React Hook Form, Zod |
| Browser chain | wagmi + viem; injected EIP-1193 and EIP-6963 providers; QIE Wallet compatibility |
| Smart contracts | Solidity 0.8.x, Hardhat 3, OpenZeppelin 5.x, no proxies, no backend keys |
| Test asset | Testnet-only `MockQUSDC` six decimals; do not mint on Mainnet |
| Production asset | QUSDC at `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5`, 6 decimals, verify live before use |
| Host | Cloudflare Pages Free + Workers Free/Hono + D1 Free; static frontend and independent API URL |
| CI | `npm ci`, build/lint/types/unit/browser checks; macOS, Windows and Ubuntu; Slither on Ubuntu |
| Release | Chain 1983 Testnet first; chain 1990 Mainnet only with independent authorisation and canary |
| Observability | Failed operation visible, indexer cursor/lag, structured non-secret logs, RPC health |

## 3. Logical architecture

```text
Browser (Next.js static app on Cloudflare Pages)
  ├── Injected EIP-1193 wallet → QIE RPC → CotallyOrders contract → QUSDC
  ├── Direct read-only viem client → public QIE RPC (money state)
  └── HTTPS → Hono Worker API → D1 (metadata, logs, metrics)
                               └── scheduled bounded eth_getLogs scan → QIE RPC

GitHub CI → npm build/test + contract checks → static deployment candidate
Local authorised signer → Testnet / Mainnet deployment (Mainnet explicitly gated)
```

**Trust boundary:** The contract is authoritative for order terms, financial status and claims. API/DB/indexer are discovery conveniences and cannot change fund entitlements. Browser wallet signs every user state-changing transaction. There is no privileged backend payment API.

## 4. Chain configuration

- Testnet: `chainId=1983`, RPC `https://rpc1testnet.qie.digital/`, explorer `https://testnet.qie.digital/`.
- Mainnet: `chainId=1990`, RPC `https://rpc1mainnet.qie.digital/`, explorer `https://mainnet.qie.digital/`.
- Runtime must validate `eth_chainId`, contract `eth_getCode`, expected token decimals and ABI call compatibility; test required `eth_getLogs`, receipts and wallet gas estimates before relying on a provider.
- Network environment flags must never permit a Testnet contract to appear as a Mainnet order. Show chain, token and contract identity plainly.
- The Mainnet token address is fixed in configuration and must be verified from the official source and live call before deployment.

## 5. Frontend technical requirements

- No SSR-only APIs, Next.js dynamic server routes, Next.js middleware, Server Actions, server-only secrets or other runtime functionality that cannot be exported statically.
- `output: 'export'`. Dynamic orders use a static `/order` route with `?id=...`; same for `/receipt?id=...`.
- All wallet-dependent UI in client components with controlled loading, pending, rejected, replaced, reverted and confirmed transaction states.
- Use bigint for base-unit amounts, locale formatting only after exact calculations; never use JavaScript floating point for token amounts.
- Always refresh or re-read relevant contract state before approvals and contributions, after receipts and on account/chain switch.
- Validate all route query parameters; no unsanitised HTML rendering of descriptions; use CSP/security headers compatible with Cloudflare Pages static assets.
- Responsive at 360px width and desktop; keyboard focus management, labels, input errors and reasonable colour contrast.

## 6. Contract requirements

Full normative design is in `03_CONTRACT_SPEC.md`. Functions must provide deterministic clearing price, exact deposit tracking and independent pull-based claim accounting. No iteration over unbounded buyer arrays, third-party pricing oracle, arbitrary token acceptance or privileged sweep of claimable funds. Use `SafeERC20`, balance delta checks, custom errors and safe state guards.

## 7. API, storage and indexer requirements

See `04_API_DATA_INDEXER.md` for endpoint and schema contracts. Hono Worker performs read-only chain indexing and authenticated off-chain metadata updates. D1 stores hashed off-chain descriptions and replayable log projections. Require fixed API page size caps, validation, caching where sound, CORS restrictions and wallet-signed nonce challenges for merchant-controlled writes. Provide direct on-chain fallback and explicit staleness reporting.

## 8. Cross-platform toolchain and scripts

- npm scripts may call `node scripts/*.mjs`, `npx hardhat`, `next`, `vitest`, `playwright`, `tsc`, `eslint` and `wrangler`. Do not embed `rm -rf`, `export`, `grep`, `sed -i`, platform drive paths or bash-only constructs.
- Use `node:path`, `node:fs/promises`, `fileURLToPath(import.meta.url)` and `process.env` for portability.
- CI should use Node 22 LTS with matching npm lockfile and include a matrix for macOS, Windows and Ubuntu. Run Slither in Ubuntu only; do not require local Docker or Python for the browser app.
- Use `npm run setup:check` to report toolchain, RPC, config and wallet prerequisites without exposing secrets.

## 9. Security non-functional requirements

- No server signing key for public payments; no secrets embedded in client bundle or committed repository.
- No high/critical unresolved finding for financial contract release; independent audit is still separate and should be sought before meaningful Mainnet customer custody.
- Contract invariants must be property-tested; on-chain successful receipt and post-state assertion for every reported lifecycle success.
- Rate-limit public write endpoints; bound metadata size and sanitise content; protect nonce replay and incorrect signer binding.
- No invented contract verification, chain finality, explorer links or traction metrics.

## 10. Availability and performance requirements

| Requirement | Target / behaviour |
|---|---|
| Contract access | Financial read/claim flows remain available if backend is offline, assuming QIE RPC and contract are operational |
| API unavailable | Show stale/unknown metadata state; never block valid on-chain claims |
| Indexed freshness | Show latest indexed block, time and confirmation policy, not 'real time' without proof |
| Free tier | Query bounded logs; avoid per-request full scans; keep each Worker invocation within current Free-plan CPU and subrequest limits |
| Database failure | API returns honest degraded response; no misleading stale financial balances |
| Security recovery | Controlled disabling of frontend new-order UI without claiming an on-chain pause unless implemented |

## 11. Deliverable commands

At least: `npm run setup:check`, `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:contracts`, `npm run test:e2e`, `npm run test:security` (Ubuntu/CI supported), `npm run test:all`, `npm run deploy:testnet`, `npm run smoke:testnet`, `npm run prepare:mainnet`, `npm run deploy:mainnet`, `npm run release:report`. Make scripts real and document missing auth requirements; remote deploys must not run as an unintended part of local test commands.

## 12. Definition of technical completion

Pass local compile, lint, typecheck, unit/property/boundary tests, local D1/Worker tests, static Next export, Playwright E2E (or clearly documented browser limitation), and actual Testnet lifecycle receipts if funded/Testnet-authorised. Produce honest gap reports for any unexecuted external dependency. Mainnet deployment and live financial canary constitute a separate authorised release, not a default result of a local code build.
