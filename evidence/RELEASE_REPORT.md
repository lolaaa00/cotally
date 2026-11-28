# COTALLY release report

Generated 2026-11-28T17:03:14.963Z from `evidence/release-status.json` · commit `155006b4baf30c05446222d945dabd89bbdecbfa`

**Overall:** BLOCKED · **Achieved gates:** LOCAL_READY, TESTNET_READY, MAINNET_CANDIDATE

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
| PASS | Test evidence recorded for the current code (docs/evidence-only commits allowed) | tested 155006b4baf30c05446222d945dabd89bbdecbfa; HEAD 155006b4baf30c05446222d945dabd89bbdecbfa; code changed since: none |
| PASS | Solhint |  |
| PASS | Slither static analysis (no High/Medium in CotallyOrders) |  |
| PASS | No high/critical advisories in shipped dependencies |  |
| PASS | No open Critical/High in docs/security/FINDINGS.md |  |
| PASS | External security review of the contract (recorded sign-off; a limited review is not an audit) | limited external review (not an audit), signed off by ometere123 on 2026-11-28 at 9f78db3; source, compiler config and lockfile unchanged since |
| PASS | QIE Testnet RPC reachable from the release environment | chain 1983 |
| BLOCKED | Receipt-verified Testnet deployment | No authorised Testnet deployer key configured |
| BLOCKED | Testnet success / failed-minimum / failed-acceptance / adversarial lifecycle |  |
| BLOCKED | Explorer source verification (Testnet) |  |
| PASS | Lifecycle on a local Mainnet fork with real QUSDC (not a Mainnet or Testnet result) | owner waiver 2026-11-23; fork rehearsal PASS at 155006b4baf30c05446222d945dabd89bbdecbfa |
| PASS | Read-only Mainnet preflight |  |
| NOT_RUN | Authorised Mainnet deployment |  |
| NOT_RUN | Mainnet source verification |  |
| NOT_RUN | Real-value QUSDC canary (settlement + refund) |  |
| BLOCKED | Worker API deployed |  |
| BLOCKED | Public frontend deployed |  |
| NOT_RUN | GitHub Actions run completed successfully for the current code | recorded run https://github.com/lolaaa00/cotally/actions/runs/46165075468 tested d36cdf5; code changed since: scripts/deploy-cloudflare.mjs, scripts/deploy-mainnet.mjs, scripts/fork-rehearsal.mjs |
| PASS | README.md present |  |
| PASS | ARCHITECTURE.md present |  |
| PASS | SECURITY.md present |  |
| PASS | TESTING.md present |  |
| PASS | DEPLOYMENT.md present |  |
| PASS | docs/ORIGINALITY.md present |  |
| PASS | docs/submission/SUBMISSION.md present |  |

## Local test counts

- build: PASS (25s) {}
- typecheck: PASS (24s) {}
- lint: PASS (18s) {}
- test:contracts: PASS (27s) {"nodeTestPassing":53}
- test:unit: PASS (15s) {"vitestPassed":55}
- test:integration: PASS (5s) {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20}
- test:security: PASS (12s) {}
- test:e2e: PASS (67s) {"playwrightPassed":13}

## Blocked gates and continuation

### TESTNET_VERIFIED

No authorised, faucet-funded Testnet deployer key; no Testnet deployment or lifecycle receipts exist

- Missing: QIE_TESTNET_DEPLOYER_PRIVATE_KEY (local .env only); Testnet QIE gas from https://www.qie.digital/faucet
- Resume: `npm run deploy:testnet && npm run verify:testnet && npm run smoke:testnet && npm run preflight`
- Proof required: chain-1983 receipts with status success, decoded events and exact balance reconciliation in evidence/testnet/*.json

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

- mainnet.deploy
- mainnet.verification
- mainnet.canary
- ci.remote

_This report never upgrades a gate because code exists. Testnet mock-token evidence is not Mainnet evidence; automated checks are not an audit._
