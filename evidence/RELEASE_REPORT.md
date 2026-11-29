# COTALLY release report

Generated 2026-11-29T19:16:56.698Z from `evidence/release-status.json` · commit `e23cf9f9a53fc89e8de716b8afab2460f868a81f`

**Overall:** SUBMISSION_READY · **Achieved gates:** LOCAL_READY, TESTNET_READY, MAINNET_CANDIDATE, MAINNET_VERIFIED, SUBMISSION_READY

**Waived (not passed):** TESTNET_VERIFIED: owner waiver 2026-11-23; fork rehearsal PASS at e23cf9f9a53fc89e8de716b8afab2460f868a81f (docs/decisions/testnet-waiver.json)

## Checks

| Status | Check | Detail |
|---|---|---|
| PASS | npm build | exit 0 {} |
| PASS | npm typecheck | exit 0 {} |
| PASS | npm lint | exit 0 {} |
| PASS | npm test:contracts | exit 0 {"nodeTestPassing":53} |
| PASS | npm test:unit | exit 0 {"vitestPassed":55} |
| PASS | npm test:integration | exit 0 {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20} |
| PASS | npm test:e2e | exit 0 {"playwrightPassed":13} |
| PASS | Test evidence recorded for the current code (docs/evidence-only commits allowed) | tested e23cf9f9a53fc89e8de716b8afab2460f868a81f; HEAD e23cf9f9a53fc89e8de716b8afab2460f868a81f; code changed since: none |
| PASS | Solhint |  |
| PASS | Slither static analysis (no High/Medium in CotallyOrders) |  |
| PASS | No high/critical advisories in shipped dependencies |  |
| PASS | No open Critical/High in docs/security/FINDINGS.md |  |
| PASS | External security review of the contract (recorded sign-off; a limited review is not an audit) | limited external review (not an audit), signed off by ometere123 on 2026-11-28 at 9f78db3; source, compiler config and lockfile unchanged since |
| PASS | QIE Testnet RPC reachable from the release environment | chain 1983 |
| BLOCKED | Receipt-verified Testnet deployment | No authorised Testnet deployer key configured |
| BLOCKED | Testnet success / failed-minimum / failed-acceptance / adversarial lifecycle |  |
| BLOCKED | Explorer source verification (Testnet) |  |
| PASS | Lifecycle on a local Mainnet fork with real QUSDC (not a Mainnet or Testnet result) | owner waiver 2026-11-23; fork rehearsal PASS at e23cf9f9a53fc89e8de716b8afab2460f868a81f |
| PASS | Read-only Mainnet preflight |  |
| PASS | Authorised Mainnet deployment |  |
| PASS | Mainnet source verification |  |
| PASS | Real-value QUSDC canary (settlement + refund) |  |
| PASS | Worker API deployed |  |
| PASS | Public frontend deployed |  |
| PASS | GitHub Actions run completed successfully for the current code | https://github.com/lolaaa00/cotally/actions/runs/46299437239 (commit e23cf9f) |
| PASS | README.md present |  |
| PASS | ARCHITECTURE.md present |  |
| PASS | SECURITY.md present |  |
| PASS | TESTING.md present |  |
| PASS | DEPLOYMENT.md present |  |
| PASS | docs/ORIGINALITY.md present |  |
| PASS | docs/submission/SUBMISSION.md present |  |

## Local test counts

- build: PASS (37s) {}
- typecheck: PASS (33s) {}
- lint: PASS (19s) {}
- test:contracts: PASS (28s) {"nodeTestPassing":53}
- test:unit: PASS (16s) {"vitestPassed":55}
- test:integration: PASS (6s) {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20}
- test:security: PASS (12s) {}
- test:e2e: PASS (67s) {"playwrightPassed":13}

## Blocked gates and continuation

## Not run

- none

_This report never upgrades a gate because code exists. Testnet mock-token evidence is not Mainnet evidence; automated checks are not an audit._
