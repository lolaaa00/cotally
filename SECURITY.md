# Security

**COTALLY has not had an independent professional audit.** Automated tests, fuzzing and Slither are not an audit. Do not deposit meaningful value.

## Model

- **Custody.** Funds sit in an immutable, non-upgradeable contract with no owner, no administrative withdrawal and no fees. Funds leave only through three paths: merchant proceeds to a fixed payout address, a buyer rebate, or a buyer full refund.
- **Backend.** The backend has no keys and no payment authority. Its signed writes cover descriptions and profiles only.
- **Frontend.** Approvals are exact. Live state is re-read and the call simulated before every signature. Wrong-chain writes are refused. A transaction is shown as successful only after a status-1 receipt.

## Controls and tests (SEC-01…SEC-12)

| Threat | Control | Test |
|---|---|---|
| Reentrancy | `nonReentrant` with checks-effects-interactions | `adversarial.test.ts` ReentrantToken: rebate, merchant, refund and join callbacks all fail with `ReentrancyGuardReentrantCall` |
| Double claims | Flags set before transfer | lifecycle and fuzz `AlreadyClaimed` |
| Payout redirect | Immutable `payoutRecipient`, which cannot be zero, the contract itself or the token | CT-002, CT-014 |
| Repricing | Immutable tiers; ABI exposes no setters | FIN-01 ABI surface test |
| Early or late acceptance | Exact boundary guards | CT-009, CT-012, T-1/T/T+1 |
| Oversubscription | Capacity check before transfer | CT-008 |
| Non-standard tokens | Fixed token, SafeERC20, exact balance delta | fee-on-transfer, false-return, no-return, paused |
| Conservation | Checked arithmetic, `totalLiabilities` | 60 seeds × 120 steps differential fuzz (`evidence/local/fuzz-extended.log`) |
| Admin drain | None exists | ABI test (no owner/sweep/upgrade/pause) |
| Cross-order effects | State keyed per order and buyer | CT-024 and fuzz |

Threat analysis follows `COTALLY_SPEC_PACK/05_SECURITY_THREAT_MODEL.md`. Findings and their disposition are in `docs/security/FINDINGS.md`.

## Residual risks (disclosed in product)

1. A merchant can accept, withdraw and not deliver.
2. QUSDC is bridged USDC. Its verified code lets a `VAULT_ROLE` holder burn tokens from **any** address, including COTALLY's pool, and one admin account can grant that role. If that happened, claims would fail and COTALLY could not stop it (finding F-04: accepted by the owner on 23 Nov 2026, not fixed).
3. QIE RPC or chain availability. During this build, the Testnet RPC refused connections for hours.
4. Phishing through look-alike links. The UI shows the full chain, contract and token before signing.

## Reporting

Please open a private security advisory on the repository, or contact the maintainers privately. There is no on-chain pause, so for a confirmed contract issue the response is to stop onboarding, disable new-offer UI and notify participants which claims remain viable.
