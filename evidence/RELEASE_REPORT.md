# COTALLY release report

Generated 2026-11-28T16:41:48.914Z from `evidence/release-status.json` · commit `9f78db3d941bc8d9c32bdfa4275a87f781a23490`

**Overall:** BLOCKED · **Achieved gates:** LOCAL_READY, TESTNET_READY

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
| PASS | Test evidence recorded for the current code (docs/evidence-only commits allowed) | tested 9f78db3d941bc8d9c32bdfa4275a87f781a23490; HEAD 9f78db3d941bc8d9c32bdfa4275a87f781a23490; code changed since: none |
| PASS | Solhint |  |
| PASS | Slither static analysis (no High/Medium in CotallyOrders) |  |
| PASS | No high/critical advisories in shipped dependencies |  |
| PASS | No open Critical/High in docs/security/FINDINGS.md |  |
| BLOCKED | Independent security review of the contract | review record status PENDING_OWNER_DECISION: The external review has no recorded findings, reviewed commit or sign-off covering contract security; Mainnet needs either the reviewer's sign-off or the owner's written waiver. |
| PASS | QIE Testnet RPC reachable from the release environment | chain 1983 |
| BLOCKED | Receipt-verified Testnet deployment | No authorised Testnet deployer key configured |
| BLOCKED | Testnet success / failed-minimum / failed-acceptance / adversarial lifecycle |  |
| BLOCKED | Explorer source verification (Testnet) |  |
| PASS | Lifecycle on a local Mainnet fork with real QUSDC (not a Mainnet or Testnet result) | owner waiver 2026-11-23; fork rehearsal PASS at 9f78db3d941bc8d9c32bdfa4275a87f781a23490 |
| BLOCKED | Read-only Mainnet preflight |  |
| NOT_RUN | Authorised Mainnet deployment |  |
| NOT_RUN | Mainnet source verification |  |
| NOT_RUN | Real-value QUSDC canary (settlement + refund) |  |
| BLOCKED | Worker API deployed |  |
| BLOCKED | Public frontend deployed |  |
| NOT_RUN | GitHub Actions run completed successfully for the current code | recorded run https://github.com/lolaaa00/cotally/actions/runs/46165075468 tested d36cdf5; code changed since: scripts/mainnet-canary.mjs |
| PASS | README.md present |  |
| PASS | ARCHITECTURE.md present |  |
| PASS | SECURITY.md present |  |
| PASS | TESTING.md present |  |
| PASS | DEPLOYMENT.md present |  |
| PASS | docs/ORIGINALITY.md present |  |
| PASS | docs/submission/SUBMISSION.md present |  |

## Local test counts

- build: PASS (25s) {}
- typecheck: PASS (25s) {}
- lint: PASS (28s) {}
- test:contracts: PASS (33s) {"nodeTestPassing":53}
- test:unit: PASS (15s) {"vitestPassed":55}
- test:integration: PASS (5s) {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20}
- test:security: PASS (11s) {}
- test:e2e: PASS (63s) {"playwrightPassed":13}

## Blocked gates and continuation

### TESTNET_VERIFIED

No authorised, faucet-funded Testnet deployer key; no Testnet deployment or lifecycle receipts exist

- Missing: QIE_TESTNET_DEPLOYER_PRIVATE_KEY (local .env only); Testnet QIE gas from https://www.qie.digital/faucet
- Resume: `npm run deploy:testnet && npm run verify:testnet && npm run smoke:testnet && npm run preflight`
- Proof required: chain-1983 receipts with status success, decoded events and exact balance reconciliation in evidence/testnet/*.json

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

- mainnet.deploy
- mainnet.verification
- mainnet.canary
- ci.remote

_This report never upgrades a gate because code exists. Testnet mock-token evidence is not Mainnet evidence; automated checks are not an audit._
