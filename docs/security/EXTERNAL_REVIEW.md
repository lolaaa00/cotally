# External contract security review

| | |
|---|---|
| Reviewer | GitHub user [`ometere123`](https://github.com/ometere123) (repository collaborator) |
| Reviewed commit | [`9f78db3`](https://github.com/lolaaa00/cotally/commit/9f78db3d941bc8d9c32bdfa4275a87f781a23490) |
| Reviewer's public statement | [Commit comment, 29 Nov 2026](https://github.com/lolaaa00/cotally/commit/9f78db3d941bc8d9c32bdfa4275a87f781a23490#commitcomment-212365470) |
| Kind | Limited, AI-assisted external review. Not a professional audit, formal verification or guarantee of safety. |
| Machine-readable record | [`docs/decisions/independent-review.json`](../decisions/independent-review.json) (read by the release gate) |

## Scope

`CotallyOrders.sol` settlement logic; merchant and buyer access control; deposit accounting and conservation; the uniform clearing price; merchant proceeds, rebates and refunds; reentrancy and duplicate claims; funding and acceptance deadlines; the immutable exposure caps; insolvency detection and the refusal of new deposits; the QUSDC dependency; and the Mainnet release safeguards.

Method: source review with AI assistance, plus examination of the findings register, the exposure-control implementation, the contract tests and the recorded release evidence. The reviewer examined but did not independently reproduce the test results.

## Findings

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| IR-01 | High | QUSDC's privileged burn can make the contract insolvent (same as F-04) | Accepted residual risk. Mitigated by immutable caps (50 QUSDC per order, 200 QUSDC total) and refusal of new deposits during a deficit. Cannot prevent burns or restore tokens; claims during a deficit are first come, first served. |
| IR-02 | Medium | Acceptance and settlement do not prove delivery (same as F-05) | Disclosed in the product and docs. |
| IR-03 | Medium | Outstanding liabilities can fill the global cap and block new deposits until claims are withdrawn | Recorded as F-12. Checkout shows how many units fit; claims are never blocked by the cap. |
| IR-04 | Low | A source review must be bound to the build that is deployed | Fixed (F-13). The release gate requires the contract sources, Hardhat config, contracts `package.json` and lockfile to be unchanged since the reviewed commit; deployment compares the live runtime bytecode with the build artifact. |

## Conclusion and sign-off

Within the reviewed scope, no further Critical or High implementation finding beyond the QUSDC issuer burn risk. The reviewer approved a controlled, owner-authorised, own-funds Mainnet deployment and small-value canary, on condition that the reviewed source and artefacts are verified, the approved caps are kept and the residual risks stay disclosed, and that public checkout waits for source verification, the settlement, rebate and refund canaries, and separate owner approval of the remaining risks.

## How the conditions were met

| Condition | Evidence |
|---|---|
| Owner authorisation of the deployment | Exact phrase enforced by `scripts/deploy-mainnet.mjs`; deployment record `evidence/mainnet/deploy-broadcast.json` |
| Reviewed source equals deployed build | `evidence/mainnet/deployment-check.json` (`runtimeMatchesArtifact: true` through two independent RPCs); contract unchanged since `9f78db3` |
| Approved caps kept | `docs/decisions/exposure-caps.json`; on-chain `maxOrderDeposit` 50000000, `maxTotalLiabilities` 200000000 |
| Source verification | `evidence/mainnet/verification.json` (fully verified on mainnet.qie.digital) |
| Settlement, rebate and refund canaries | `evidence/mainnet/canary.json` (17/17 receipts, exact reconciliation) |
| Separate owner approval before public checkout | `docs/decisions/public-checkout.json` |

The reviewer's follow-up comment confirms these remediations and the canary result and considers COTALLY technically ready for submission, subject to continued disclosure and monitoring of the remaining risks.
