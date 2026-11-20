# COTALLY release report

Generated 2026-11-20T22:45:12.892Z from `evidence/release-status.json` · commit `8a388bbcb365ec60481005bb2d03ac0b2db347fb` (uncommitted changes present)

**Overall:** BLOCKED · **Achieved gates:** LOCAL_READY, TESTNET_READY

## Checks

| Status | Check | Detail |
|---|---|---|
| PASS | npm build | exit 0 {} |
| PASS | npm typecheck | exit 0 {} |
| PASS | npm lint | exit 0 {} |
| PASS | npm test:contracts | exit 0 {"nodeTestPassing":48} |
| PASS | npm test:unit | exit 0 {"vitestPassed":47} |
| PASS | npm test:integration | exit 0 {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20} |
| PASS | npm test:e2e | exit 0 {"playwrightPassed":13} |
| PASS | Test evidence recorded for the current code (docs/evidence-only commits allowed) | tested bf9f4fba196c610e223b915ea2300f4dbdbca4de; HEAD 8a388bbcb365ec60481005bb2d03ac0b2db347fb; code changed since: none |
| PASS | Solhint |  |
| PASS | Slither static analysis (no High/Medium in CotallyOrders) |  |
| PASS | No high/critical advisories in shipped dependencies |  |
| PASS | No open Critical/High in docs/security/FINDINGS.md |  |
| BLOCKED | Independent professional security review | External requirement; automated checks are not an audit |
| FAIL | QIE Testnet RPC reachable from the release environment | unreachable at 2026-11-20T22:44:44.119Z: {"error":"UND_ERR_CONNECT_TIMEOUT"} |
| BLOCKED | Receipt-verified Testnet deployment | No authorised Testnet deployer key configured |
| BLOCKED | Testnet success / failed-minimum / failed-acceptance / adversarial lifecycle |  |
| BLOCKED | Explorer source verification (Testnet) |  |
| BLOCKED | Read-only Mainnet preflight |  |
| NOT_RUN | Authorised Mainnet deployment |  |
| NOT_RUN | Mainnet source verification |  |
| NOT_RUN | Real-value QUSDC canary (settlement + refund) |  |
| BLOCKED | Worker API deployed |  |
| BLOCKED | Public frontend deployed |  |
| NOT_RUN | GitHub Actions run completed successfully | REMOTE_CI_NOT_RUN unless a real run is recorded |
| PASS | README.md present |  |
| PASS | ARCHITECTURE.md present |  |
| PASS | SECURITY.md present |  |
| PASS | TESTING.md present |  |
| PASS | DEPLOYMENT.md present |  |
| PASS | docs/ORIGINALITY.md present |  |
| PASS | docs/submission/SUBMISSION.md present |  |

## Local test counts

- build: PASS (53s) {}
- typecheck: PASS (40s) {}
- lint: PASS (33s) {}
- test:contracts: PASS (74s) {"nodeTestPassing":48}
- test:unit: PASS (28s) {"vitestPassed":47}
- test:integration: PASS (15s) {"lifecycleChecksPassed":27,"lifecycleChecks":27,"lifecycleTransactions":20}
- test:security: PASS (43s) {}
- test:e2e: PASS (221s) {"playwrightPassed":13}

## Blocked gates and continuation

### TESTNET_VERIFIED

QIE Testnet RPC unreachable from this machine at last probe; No authorised, faucet-funded Testnet deployer key; no Testnet deployment or lifecycle receipts exist

- Missing: QIE_TESTNET_DEPLOYER_PRIVATE_KEY (local .env only); Testnet QIE gas from https://www.qie.digital/faucet; reachable QIE Testnet RPC (or QIE_TESTNET_RPC_URL)
- Resume: `npm run deploy:testnet && npm run verify:testnet && npm run smoke:testnet && npm run preflight`
- Proof required: chain-1983 receipts with status success, decoded events and exact balance reconciliation in evidence/testnet/*.json

### MAINNET_CANDIDATE

Requires TESTNET_VERIFIED, Slither PASS, read-only Mainnet preflight and an independent security review

- Missing: TESTNET_VERIFIED; independent security review sign-off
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
