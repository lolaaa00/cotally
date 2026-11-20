# Security Threat Model and Review Plan

**Scope:** COTALLY v1, wallets, contract, metadata, backend indexer, CI and release operations. **Status:** Threat analysis only, not an audit or proof of security.

## 1. Assets and trust boundaries

| Asset | Custodian/authority | Main risk |
|---|---|---|
| Buyer deposits | Non-upgradeable CotallyOrders contract | Permanent loss/incorrect entitlement/unauthorised transfer |
| Merchant proceeds | Same contract until claimed | Wrong amount/recipient or unauthorised payout |
| Buyer rebates/refunds | Same contract until claimed | Double-claim, blocked withdrawal or value shortfall |
| Signing keys | Each user's wallet; local authorised deployer | Exposure or phishing |
| Offer terms | Contract and on-chain hash | False price, hidden changes, incorrect displayed metadata |
| Public metadata | D1/Worker | Tampering, phishing, impersonation and availability |
| Indexer | Worker/RPC/D1 | False or stale payment status, missed logs and reorg |
| Release binaries | GitHub source/lockfile/build | Supply chain tampering or misconfigured chain/token |

Main trust boundary: on-chain financial entitlements are independent of the Worker, D1, merchant web profile and submitted public descriptions. QUSDC, QIE validators/RPC and customer wallets remain external trust dependencies.

## 2. Attacker models

1. Malicious merchant publishes misleading or impossible delivery claims, encourages deposits, or attempts late acceptance/repricing.
2. Malicious buyer races fills, exploits token callbacks, retries claims or manipulates amounts/approval UI.
3. External actor spoofs wallet identity, intercepts unsigned metadata, substitutes QR/links or phishes users.
4. Compromised API/DB/indexer publishes altered product content, counterfeit transactions or manipulated metrics.
5. Compromised CI/release process injects wrong contract, network, QUSDC token or code.
6. Adversarial ERC-20 token causes reentrancy, fee-on-transfer, revert, pause or unexpectedly changes operational behaviour.
7. RPC providers return stale/incomplete data or throttle log scans.

## 3. Financial controls

| ID | Threat | P0 mitigation | Required verification |
|---|---|---|---|
| SEC-01 | Reentrancy | CEI + OpenZeppelin `ReentrancyGuard` + `SafeERC20` | Malicious callback mock and repeated claim |
| SEC-02 | Double spend/claims | On-chain claimed flags updated before external transfer | Sequential and reentrant repeat claim tests |
| SEC-03 | Merchant redirect | Immutable merchant/payout recipient; zero address rejected | Wrong-recipient and nonmerchant tests |
| SEC-04 | Repricing | Immutable on-chain tiers; deterministic clearing-price function | Tier boundary and mid-order mutation attempts |
| SEC-05 | Locked failed deposits | Independent pull refund on minimum/acceptance failure | Full failure lifecycle on local + Testnet |
| SEC-06 | Early/late acceptance | Exact close/acceptance timestamp guards | Boundary time tests |
| SEC-07 | Oversubscription | Check max units before transfer; revert atomically | Last-unit race and max+1 tests |
| SEC-08 | Nonstandard transfer | Token allowlist, `SafeERC20`, exact balance delta on funding | Fee-on-transfer, transfer-revert, false-return mocks |
| SEC-09 | Supply invariant breach | Checked arithmetic, conservation invariants per order | Stateful fuzz and reference model |
| SEC-10 | Admin drain/proxy | No owner sweep or upgrades; no privileged settlement | ABI/manual storage and access review |
| SEC-11 | Order cross-contamination | Accounting keyed by order and buyer | Randomised multi-order interactions |
| SEC-12 | Refund/proceeds overlap | Mutually exclusive accepted/failed state | Transition and malicious sequence test |

## 4. Wallet and frontend controls

- Before requesting user signature, display exact chain (1983 or 1990), contract address, QUSDC address, amount, beneficiary and call type.
- After wallet account/chain changes, invalidate pending simulations, allowances and cached transaction state; refuse wrong-chain writes.
- Use exact limited ERC-20 approvals where practicable, rather than unnecessary unlimited allowances; explain approvals and revoke options.
- Before an order join, re-read live price, open status, min/max and current quantity to avoid misleading pre-sign state. Treat simulation as a safety check, not a finality guarantee.
- Show `pending`, `included`, `receipt-success`, `receipt-reverted`, `confirmed-by-policy` distinctly. Never use local Promise resolution alone as payment proof.
- Do not silently substitute token addresses or rely on `symbol()` alone; verify configured chain/code/decimals.
- Prevent unsanitised HTML/URLs from product metadata; mark unverified merchant-provided claims and images.
- Don't display a wallet profile as government-verified merchant identity.

## 5. Backend/API controls

- SIWE/EIP-712 nonce-based signed writes with short expiries, domain and chain binding, atomic nonce consumption and replay rejection.
- Strict schema validation, body size caps, length caps, pagination, content sanitisation and conservative CORS.
- Rate-limit public write endpoints; CAPTCHA/paid anti-bot tooling is not required for initial release, but abusive traffic must have a bounded response.
- Logs must not contain secrets, signatures with reusable nonce value after use, or private personal data.
- Treat indexer data as untrusted projection; independently verify chain logs, chain ID, receipt status and block hash.
- Record DB schema version and use migrations; application cannot overwrite canonical metadata for an existing hash.
- Monitor DNS/host spoofing; user-facing external links must be allowlisted where sensible.

## 6. External residual risks

**Critical:** QUSDC is a bridged token and the protocol relies on its transfer behaviour, issuer/admin controls, bridge backing and liquidity. If the token is paused, frozen, compromised or unavailable, claim transfers may fail even if COTALLY is correct.

**Critical:** A merchant may fail to deliver after accepting and claiming on-chain proceeds. There is no shipping oracle or disputes arbitration in v1, so don't advertise guaranteed fulfilment.

**Operational:** QIE chain delays, RPC outages, explorer limitations, approval phishing and gas volatility may prevent timely transactions. Testnet cannot fully model Mainnet token controls or liquidity.

**Regulatory:** Obtain professional advice before broad consumer/multi-jurisdiction payment launch as appropriate. No legal-compliance certification is implied.

## 7. Static and dynamic review

- Run compiler warnings-as-reviewed, Solhint, Slither and npm dependency inspection.
- Manually review full financial state machine, external calls, token approval patterns and revert behaviour.
- Property/fuzz test many sequences of joins, closures, acceptances and claims.
- Differentially compare on-chain states with a small independent TypeScript accounting model.
- Verify deployment configuration, bytecode, immutable values, direct token calls and chain-specific addresses.
- Audit findings must be documented with severity, line/location, exploit preconditions, fix, regression tests and retest results.
- A clean test suite is **not** an external professional audit.

## 8. Incident response

No auto-upgrade or privileged recovery of funds should exist. The application can show a prominent warning and disable *frontend* creation, but that does not stop direct contract calls. For a serious financial vulnerability, stop user onboarding, preserve evidence, notify participants, explain which claims remain viable, and seek independent response. Do not describe frontend toggles as an on-chain pause. Any guardian functionality that blocks new exposure requires a separate reviewed specification and explicit acceptance, while claims must remain available.

## 9. Financial release blockers

Any unresolved high/critical vulnerability, failed conservation invariant, missing refund path, incorrect live token, unverified deployment code, unsupported token behaviour or inability to reconcile Mainnet canary balances is a **hard financial-release block**. The hackathon deadline does not override this rule. Testnet mock evidence alone is insufficient to authorise public real-value deposits.
