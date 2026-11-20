# QIE Hackathon Submission and Demonstration Plan

**Event:** QIE Hackathon 3.0 | **Primary track:** Commerce & Real World | **Prepared:** 18 November 2026

## 1. Official submission facts

From the published QIE hackathon website and terms (recheck immediately before submission):

- Submission deadline **30 November 2026, 23:59 CET**, equivalent to **23:59 WAT** on that date.
- Demo week **1–5 December 2026**; stated winner announcement **10 December 2026**.
- QIE website emphasises a **live Mainnet deployment**, real usage and a working demo, not merely Testnet.
- The submission quickstart asks for **GitHub repository, live demo URL, deployed contract address and chosen track**.
- Terms require original work, comprehensive documentation, working demo/prototype and compliance with local law; **one submission per team**.
- Published weighted judging: innovation/creativity 25%; technical quality 25%; real-world impact 25%; presentation/demonstration 25%.
- The public page advertises a 50% initial / 50% milestone prize framework; prize amount and payment mechanics are subject to official terms and organiser discretion.
- Anti-abuse restrictions prohibit copied, recycled, superficial and minimally developer-contributed AI projects. The team must genuinely inspect, test, explain and own the code; attaching a detailed AI prompt does **not** substitute for developer work.

Sources: https://hackathon.qie.digital/ , https://hackathon.qie.digital/terms , https://www.qie.digital/hackathon . No automatic submission or invented form completion.

## 2. Primary submission narrative

**Title:** COTALLY — Buy together. Unlock better prices.

**One-sentence description:** Merchant-committed group procurement on QIE: buyers fund quantities, an immutable tier schedule determines a shared final unit price, and the contract accounts for merchant proceeds and individually claimable rebates or failed-order refunds.

**Problem:** Manually coordinated group purchases place disproportionate trust in one organiser to receive payments, enforce volume discounts and settle what everyone owes.

**Solution:** An on-chain order terms hash and tier schedule govern a fixed-price deposit and uniform clearing price, while each participant controls their own claim.

**Limitation:** Blockchain settlement does not guarantee physical/digital delivery, identity verification, restitution after merchant withdrawal or merchant legitimacy.

**Ecosystem fit:** QIE Mainnet smart contract, injected QIE-compatible wallets, official bridged QUSDC payment token and real explorer-verifiable transactions. Do not claim QIE ID or QIEDEX integration unless actually implemented and evidenced.

## 3. Submission deliverables and evidence location

| Deliverable | Source | Completion proof |
|---|---|---|
| Public repository | GitHub URL | Readable code, commit hash, install/build instructions |
| Working app | Cloudflare Pages URL | Browser-tested actual routes, network gating, real wallet path |
| Mainnet contract | QIE chain 1990 address | Verified bytecode/source, deployment receipt, constructor manifest |
| Demo | Live URL and video if genuinely produced | Successful observable workflows, not mock-only screens |
| Security/readme | Repo `README.md`, `SECURITY.md`, `docs/security/` | Test output, threat model, candid unreviewed risks |
| Novelty proof | `docs/ORIGINALITY.md` | Real competitor comparisons and concrete differentiators |
| Financial evidence | `evidence/mainnet/` | Real hashes, post-state, balance reconciliation, readable receipt links |
| Traction | `docs/TRACTION.md` and metrics page | Verifiable independent use if it exists; otherwise label unavailable |
| Team contribution | Commit history, test reviews, decisions | Meaningful human engineering work and verification |
| Continued plan | `docs/submission/90_DAY_PLAN.md` | Three measurable adoption milestones as proposed targets |

The pack must include blank/blocked templates rather than fabricated files where actual hashes, addresses or URLs do not yet exist.

## 4. Six-minute judge-ready demo

| Time | Scene | Objective | Evidence |
|---|---|---|---|
| 0:00–0:40 | Actual merchant problem and clear differentiator | Explain why bill splitting is not the product | Fixed tier schedule |
| 0:40–1:30 | Merchant creates an order, signing immutable terms | Prove commercial commitment | Successful event, offer hash |
| 1:30–2:45 | Different buyer wallets contribute quantities | Prove independent participation | Successful receipts, positions |
| 2:45–3:45 | Show funded close, correct price tier and merchant acceptance | Prove deterministic clearing | Contract reads and accepted event |
| 3:45–4:35 | Merchant claims; buyers claim rebates | Prove money conservation | Balance reconciliation |
| 4:35–5:25 | Show failed-order refund path on another order | Prove failure safety | Direct buyer refund receipt |
| 5:25–6:00 | Open public receipt, test report and known limits | Prove verifiability and honesty | Explorer, repository, status |

Because live funds cannot be assumed in a demo, the sequence can use previously **recorded, independently verifiable Mainnet transactions** plus a live non-spending UI walkthrough. If Mainnet lifecycle proofs are missing, label the demonstration appropriately and do not claim production acceptance.

Use anonymised/non-sensitive screenshots; never expose secrets or local signing keys.

## 5. Judging alignment

- **Innovation (25%):** exact competitor matrix and real differences between generic MultiPay and deterministic group unit pricing; avoid world-first claims.
- **Technical quality (25%):** non-upgradeable contract, exact balances, invariants, tests, receipts, trust boundaries and source verification.
- **Real-world usefulness (25%):** documented merchant use case, ease of group purchase, genuine participation if available, commercial risks and plan.
- **Presentation (25%):** 6-minute polished walkthrough and readable public order evidence with no fake success statuses.

Multiple QIE integrations may receive bonus consideration, but do not add QIEDEX swaps, identity oracles or other risky integrations only for checkbox purposes. Reliable use of QIE Wallet, QIE Mainnet and QUSDC comes first.

## 6. Calendar and milestone sequence

| Target date (2026) | Gate | Required outcome |
|---|---|---|
| Nov 18–19 | Feasibility freeze | RPC, QUSDC reads, merchant pilot concept, exact contract spec |
| Nov 20–22 | Financial engine | Contract fully tested locally, invariants and negative cases |
| Nov 23–25 | Product integration | Static Next.js web, Hono/D1, wallet/receipt flows and local E2E |
| Nov 26–27 | Security/Testnet | Live funded Testnet lifecycles, independent review, release manifest |
| Nov 28–29 | Mainnet canary and evidence | Explicitly authorised low-value deployment and verified claim paths, if gates pass |
| Nov 30 | Submission | Source, URL, contracts, demo, disclosures and final form submitted by deadline |
| Dec 1–5 | Demo week | Rehearsed working demo, honest evidence, reproducible walkthrough |
| Post-hackathon | Traction | Measure repeat merchant usage and actual fulfilment, seek security review |

Targets are aggressive and conditional; if a high-severity fund-safety issue appears, **block Mainnet release** rather than bypassing review for the deadline.

## 7. Ninety-day commercial milestones (proposed; not achieved)

1. **Merchant onboarding:** Recruit at least five genuinely independent participating merchants, measuring signed commitments and real offer creation rather than wallet-only counts.
2. **Repeat orders:** At least three of the onboarded merchants publish a second real offer, indicating repeat utility.
3. **Verified buyer activity:** Show independent wallet participation and successful, documented merchant-order fulfilment feedback; report accurate counts and volume with QA/canary activity separately excluded.

Official milestone obligations for prize recipients must be confirmed with the organiser. Do not present our suggested targets as the organiser's binding thresholds.

## 8. Final human submission checklist

- [ ] Confirm current event status, team eligibility, one-entry restriction and submission portal fields.
- [ ] Review source licences and project originality with actual human developer sign-off.
- [ ] Confirm production checkout is safe to expose; otherwise do not handle public Mainnet funds.
- [ ] Verify correct chain/token/address/website/contract, including actual Mainnet explorer URLs.
- [ ] Verify all visible user and merchant claims, demo footage and traction numbers.
- [ ] Review redaction of keys, API tokens, sensitive metadata and wallets used for security testing.
- [ ] Submit manually or through explicitly authorised account automation; record official submission confirmation only after success.
