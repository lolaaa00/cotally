# COTALLY release report

Generated 2026-12-01T14:34:43.670Z from `evidence/release-status.json` · commit `247f10d03970268174c85d71075a970939383b50`

**Overall:** BLOCKED · **Achieved gates:** LOCAL_READY, TESTNET_READY

**Waived (not passed):** TESTNET_VERIFIED: owner waiver 2026-11-23; fork rehearsal PASS at 247f10d03970268174c85d71075a970939383b50 (docs/decisions/testnet-waiver.json)

## Checks

| Status | Check | Detail |
|---|---|---|
| PASS | npm build | exit 0 {} |
| PASS | npm typecheck | exit 0 {} |
| PASS | npm lint | exit 0 {} |
| PASS | npm test:contracts | exit 0 {"nodeTestPassing":53} |
| PASS | npm test:unit | exit 0 {"vitestPassed":70} |
| PASS | npm test:integration | exit 0 {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20} |
| PASS | npm test:e2e | exit 0 {"playwrightPassed":18} |
| PASS | Test evidence recorded for the current code (docs/evidence-only commits allowed) | tested 247f10d03970268174c85d71075a970939383b50; HEAD 247f10d03970268174c85d71075a970939383b50; code changed since: none |
| PASS | Solhint |  |
| PASS | Slither static analysis (no High/Medium in CotallyOrders) |  |
| PASS | No high/critical advisories in shipped dependencies |  |
| PASS | No open Critical/High in docs/security/FINDINGS.md |  |
| BLOCKED | External security review of the contract (recorded sign-off; a limited review is not an audit) | contract source, compiler config or dependencies changed since reviewed commit 9f78db3: package-lock.json |
| PASS | QIE Testnet RPC reachable from the release environment | chain 1983 |
| BLOCKED | Receipt-verified Testnet deployment | No authorised Testnet deployer key configured |
| BLOCKED | Testnet success / failed-minimum / failed-acceptance / adversarial lifecycle |  |
| BLOCKED | Explorer source verification (Testnet) |  |
| PASS | Lifecycle on a local Mainnet fork with real QUSDC (not a Mainnet or Testnet result) | owner waiver 2026-11-23; fork rehearsal PASS at 247f10d03970268174c85d71075a970939383b50 |
| BLOCKED | Read-only Mainnet preflight |  |
| PASS | Authorised Mainnet deployment |  |
| PASS | Mainnet source verification |  |
| PASS | Real-value QUSDC canary (settlement + refund) |  |
| PASS | Worker API deployed |  |
| PASS | Public frontend deployed |  |
| NOT_RUN | GitHub Actions run completed successfully for the current code | recorded run https://github.com/lolaaa00/cotally/actions/runs/46646710135 tested 70706e8; code changed since: apps/web/app/order/page.tsx, apps/web/app/receipt/page.tsx, apps/web/src/components/dashboard.tsx |
| PASS | README.md present |  |
| PASS | ARCHITECTURE.md present |  |
| PASS | SECURITY.md present |  |
| PASS | TESTING.md present |  |
| PASS | DEPLOYMENT.md present |  |
| PASS | docs/ORIGINALITY.md present |  |
| PASS | docs/submission/SUBMISSION.md present |  |

## Local test counts

- build: PASS (55s) {}
- typecheck: PASS (53s) {}
- lint: PASS (24s) {}
- test:contracts: PASS (31s) {"nodeTestPassing":53}
- test:unit: PASS (32s) {"vitestPassed":70}
- test:integration: PASS (6s) {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20}
- test:security: PASS (14s) {}
- test:e2e: PASS (195s) {"playwrightPassed":18}

## Blocked gates and continuation

### MAINNET_CANDIDATE

Requires Testnet evidence or a recorded owner waiver with a current fork rehearsal, Slither PASS, no open High/Critical finding, read-only Mainnet preflight and an independent security review

- Missing: independent security review sign-off or a recorded owner waiver
- Resume: `npm run test:security && npm run prepare:mainnet && npm run preflight`
- Proof required: evidence/mainnet/readiness.json status MAINNET_CANDIDATE

### MAINNET_VERIFIED

Mainnet deployment requires explicit human authorisation, real QIE gas and own QUSDC for the canary

- Missing: explicit written authorisation naming chain 1990, QUSDC, signer and commit; QIE gas on the Mainnet deployer; small own-funds QUSDC for canary
- Resume: `MAINNET_DEPLOY_AUTHORIZATION='<phrase from prepare:mainnet>' npm run deploy:mainnet -- --broadcast`
- Proof required: chain-1990 deployment receipt, verified source, reconciled canary receipts

### SUBMISSION_READY

Needs MAINNET_VERIFIED plus live Cloudflare deployment and human review of the submission

- Missing: MAINNET_VERIFIED; CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_D1_DATABASE_ID; human submission on https://hackathon.qie.digital/
- Resume: `npm run deploy:api && npm run deploy:pages && npm run preflight`
- Proof required: public URL, verified Mainnet contract, demo video produced by the team

## Not run

- ci.remote

_This report never upgrades a gate because code exists. Testnet mock-token evidence is not Mainnet evidence; automated checks are not an audit._
