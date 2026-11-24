# Independent review guide

Thank you for reviewing COTALLY. No independent review has happened yet, and Mainnet deployment is blocked on it. The code was built with substantial AI assistance (see the commit trailers), so please assume nothing is correct because a test says so.

## Scope

| Priority | File | Why |
|---|---|---|
| 1 | `packages/contracts/contracts/CotallyOrders.sol` | Holds all user funds. Immutable once deployed: no owner, no pause, no upgrade. |
| 2 | `scripts/deploy-mainnet.mjs`, `scripts/prepare-mainnet.mjs` | Mainnet deployment guards. The broadcast path has never been run. |
| 3 | `apps/web/src/components/order/`, `apps/web/src/hooks/use-tx-flow.ts` | Approvals, pre-sign checks, transaction status |
| 4 | `apps/api/src/auth.ts`, `apps/api/src/indexer.ts` | Signed writes and indexing. No authority over funds. |

Out of scope: `MockQUSDC.sol` and `contracts/test/` are never deployed to Mainnet.

## Please try to break

1. Claiming twice, or claiming both a rebate and a refund.
2. Paying out more than was deposited, or using one order's money for another.
3. Locking funds so that a buyer or merchant can never claim.
4. Status boundaries: exactly at `fundingDeadline`, exactly at `acceptanceDeadline`, and selling out early.
5. Reentrancy through the payment token on `joinOrder` and all three claim functions.
6. Merchant manipulation: buying their own units, self-filling to close early, or choosing thresholds that mislead buyers.
7. Rounding, overflow or unsafe narrowing in price, unit and deposit arithmetic.
8. `claimMerchantProceeds` being callable by anyone.

## Known and accepted

- **F-04 (High, accepted by the owner, not fixed):** a QUSDC `VAULT_ROLE` holder can burn tokens held by the contract.
- QIE Testnet was waived (faucet offline). A local Mainnet-fork rehearsal was run instead.
- Tokens sent directly to the contract cannot be recovered.
- The contract does not prove delivery.

See `docs/security/FINDINGS.md`, `docs/architecture/CONTRACT.md`, `COTALLY_SPEC_PACK/03_CONTRACT_SPEC.md` and `docs/decisions/`.

## Run it

Node 22.13 or newer.

```bash
npm ci
npm run build
npm run test:contracts
```

Extended fuzzing:

```bash
FUZZ_RUNS=60 FUZZ_STEPS=120 npm run test:contracts
```

Other checks: `npm run test:coverage`, `npm run test:security` (needs Slither 0.11.3 and solc 0.8.28), and `npm run rehearse:mainnet-fork` (needs Foundry's `anvil`; sends nothing to QIE).

## Reporting

Please give the commit hash you reviewed and, for each issue: severity (Critical, High, Medium, Low, Info), location, how it can be exploited, and a suggested fix. Also state clearly what you did **not** review. Report Critical and High issues privately to the owner rather than in a public issue.
