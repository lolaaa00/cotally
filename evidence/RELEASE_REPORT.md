# COTALLY release report

Generated 2026-12-02T10:31:46.417Z from `evidence/release-status.json` · commit `c2a1a32c2533c66e8ee1e9975a1a94eb732cc045`

**Overall:** SUBMISSION_READY · **Achieved gates:** LOCAL_READY, TESTNET_READY, MAINNET_CANDIDATE, MAINNET_VERIFIED, SUBMISSION_READY

**Waived (not passed):** TESTNET_VERIFIED: owner waiver 2026-11-23; fork rehearsal PASS at c2a1a32c2533c66e8ee1e9975a1a94eb732cc045 (docs/decisions/testnet-waiver.json)
**Waived (not passed):** external.independent-audit: limited external review (not an audit) signed off by ometere123 at 70706e8; later change to package-lock.json (ws pinned to 8.23.0 for GHSA-37g9-w4hg-h9qr; three nested ws@8.21.0 entries removed) was NOT reviewed and was accepted by the owner on 2026-12-02 (docs/decisions/independent-review.json)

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
| PASS | Test evidence recorded for the current code (docs/evidence-only commits allowed) | tested c2a1a32c2533c66e8ee1e9975a1a94eb732cc045; HEAD c2a1a32c2533c66e8ee1e9975a1a94eb732cc045; code changed since: none |
| PASS | Solhint |  |
| PASS | Slither static analysis (no High/Medium in CotallyOrders) |  |
| PASS | No high/critical advisories in shipped dependencies |  |
| PASS | No open Critical/High in docs/security/FINDINGS.md |  |
| BLOCKED | External security review of the contract (recorded sign-off; a limited review is not an audit) | limited external review (not an audit) signed off by ometere123 at 70706e8; later change to package-lock.json (ws pinned to 8.23.0 for GHSA-37g9-w4hg-h9qr; three nested ws@8.21.0 entries removed) was NOT reviewed and was accepted by the owner on 2026-12-02. This check stays BLOCKED because the reviewer did not review that change. |
| PASS | QIE Testnet RPC reachable from the release environment | chain 1983 |
| BLOCKED | Receipt-verified Testnet deployment | No authorised Testnet deployer key configured |
| BLOCKED | Testnet success / failed-minimum / failed-acceptance / adversarial lifecycle |  |
| BLOCKED | Explorer source verification (Testnet) |  |
| PASS | Lifecycle on a local Mainnet fork with real QUSDC (not a Mainnet or Testnet result) | owner waiver 2026-11-23; fork rehearsal PASS at c2a1a32c2533c66e8ee1e9975a1a94eb732cc045 |
| PASS | Read-only Mainnet preflight |  |
| PASS | Authorised Mainnet deployment |  |
| PASS | Mainnet source verification |  |
| PASS | Real-value QUSDC canary (settlement + refund) |  |
| PASS | Worker API deployed |  |
| PASS | Public frontend deployed |  |
| NOT_RUN | GitHub Actions run completed successfully for the current code | recorded run https://github.com/lolaaa00/cotally/actions/runs/46766563594 tested 231d4a9; code changed since: scripts/lib/common.mjs, scripts/preflight.mjs, scripts/prepare-mainnet.mjs |
| PASS | README.md present |  |
| PASS | ARCHITECTURE.md present |  |
| PASS | SECURITY.md present |  |
| PASS | TESTING.md present |  |
| PASS | DEPLOYMENT.md present |  |
| PASS | docs/ORIGINALITY.md present |  |
| PASS | docs/submission/SUBMISSION.md present |  |

## Local test counts

- build: PASS (33s) {}
- typecheck: PASS (27s) {}
- lint: PASS (20s) {}
- test:contracts: PASS (27s) {"nodeTestPassing":53}
- test:unit: PASS (20s) {"vitestPassed":74}
- test:integration: PASS (5s) {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20}
- test:security: PASS (13s) {}
- test:e2e: PASS (119s) {"playwrightPassed":18}

## Blocked gates and continuation

## Not run

- ci.remote

_This report never upgrades a gate because code exists. Testnet mock-token evidence is not Mainnet evidence; automated checks are not an audit._
