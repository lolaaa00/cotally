# COTALLY release report

Generated 2026-12-01T18:33:37.109Z from `evidence/release-status.json` · commit `515ad1538a9d93d62877180d3dc8367f227d0f7c`

**Overall:** SUBMISSION_READY · **Achieved gates:** LOCAL_READY, TESTNET_READY, MAINNET_CANDIDATE, MAINNET_VERIFIED, SUBMISSION_READY

**Waived (not passed):** TESTNET_VERIFIED: owner waiver 2026-11-23; fork rehearsal PASS at 515ad1538a9d93d62877180d3dc8367f227d0f7c (docs/decisions/testnet-waiver.json)

## Checks

| Status | Check | Detail |
|---|---|---|
| PASS | npm build | exit 0 {} |
| PASS | npm typecheck | exit 0 {} |
| PASS | npm lint | exit 0 {} |
| PASS | npm test:contracts | exit 0 {"nodeTestPassing":53} |
| PASS | npm test:unit | exit 0 {"vitestPassed":74} |
| PASS | npm test:integration | exit 0 {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20} |
| PASS | npm test:e2e | exit 0 {"playwrightPassed":18} |
| PASS | Test evidence recorded for the current code (docs/evidence-only commits allowed) | tested 515ad1538a9d93d62877180d3dc8367f227d0f7c; HEAD 515ad1538a9d93d62877180d3dc8367f227d0f7c; code changed since: none |
| PASS | Solhint |  |
| PASS | Slither static analysis (no High/Medium in CotallyOrders) |  |
| PASS | No high/critical advisories in shipped dependencies |  |
| PASS | No open Critical/High in docs/security/FINDINGS.md |  |
| PASS | External security review of the contract (recorded sign-off; a limited review is not an audit) | limited external review (not an audit), signed off by ometere123 on 2026-11-28, renewed 2026-12-01 at 70706e8; source, compiler config and lockfile unchanged since |
| PASS | QIE Testnet RPC reachable from the release environment | chain 1983 |
| BLOCKED | Receipt-verified Testnet deployment | No authorised Testnet deployer key configured |
| BLOCKED | Testnet success / failed-minimum / failed-acceptance / adversarial lifecycle |  |
| BLOCKED | Explorer source verification (Testnet) |  |
| PASS | Lifecycle on a local Mainnet fork with real QUSDC (not a Mainnet or Testnet result) | owner waiver 2026-11-23; fork rehearsal PASS at 515ad1538a9d93d62877180d3dc8367f227d0f7c |
| PASS | Read-only Mainnet preflight |  |
| PASS | Authorised Mainnet deployment |  |
| PASS | Mainnet source verification |  |
| PASS | Real-value QUSDC canary (settlement + refund) |  |
| PASS | Worker API deployed |  |
| PASS | Public frontend deployed |  |
| NOT_RUN | GitHub Actions run completed successfully for the current code | recorded run https://github.com/lolaaa00/cotally/actions/runs/46646710135 tested 70706e8; code changed since: apps/api/src/app.ts, apps/api/src/env.ts, apps/api/test/api.test.ts |
| PASS | README.md present |  |
| PASS | ARCHITECTURE.md present |  |
| PASS | SECURITY.md present |  |
| PASS | TESTING.md present |  |
| PASS | DEPLOYMENT.md present |  |
| PASS | docs/ORIGINALITY.md present |  |
| PASS | docs/submission/SUBMISSION.md present |  |

## Local test counts

- build: PASS (26s) {}
- typecheck: PASS (25s) {}
- lint: PASS (19s) {}
- test:contracts: PASS (30s) {"nodeTestPassing":53}
- test:unit: PASS (17s) {"vitestPassed":74}
- test:integration: PASS (6s) {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20}
- test:security: PASS (15s) {}
- test:e2e: PASS (121s) {"playwrightPassed":18}

## Blocked gates and continuation

## Not run

- ci.remote

_This report never upgrades a gate because code exists. Testnet mock-token evidence is not Mainnet evidence; automated checks are not an audit._
