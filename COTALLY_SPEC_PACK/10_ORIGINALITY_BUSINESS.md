# Originality, Positioning and Commercial Validation

**Status:** evidence-first market thesis, not a novelty certificate | **Date:** 18 November 2026

## 1. Originality risk

The initial COTALLY idea — a shared payment link with group contributions, escrow and refunds — is **not original**. Comparable products already exist. A previous QIE hackathon winner also includes collective-payment functionality. Do not submit COTALLY as if group payments, group discounts or on-chain escrow were invented here.

COTALLY's narrow technical/commercial thesis is a merchant-fixed, quantity-triggered **uniform clearing-price group order** in which each buyer reserves units at the maximum price; every accepted buyer receives the same final unit price; the merchant receives exactly the cleared purchase amount; buyer rebates or failure refunds are directly claimable without administrative permission.

This particular combination may still overlap with existing group-buy systems. The project must distinguish itself with a demonstrably correct, usable merchant workflow, transparent implementation and credible adoption. 'First on QIE' is not established and must not be asserted without independent evidence.

## 2. Competitor comparison (research starting points)

| Comparable product | Known overlap | COTALLY differentiator to demonstrate | Verification task |
|---|---|---|---|
| Qantara / QantaraMultiPay | QIE group invoice contributions, settlement, refund; separate escrow and payment tools | Unit commitments + immutable tier schedule + uniform final price + individual rebate conservation | Review deployed ABI/source and repository; document exact exclusions/inclusions |
| Ripplit | Multi-payer checkout, conditional completion and expiration refunds | Merchant's quantity-pricing schedule, unlike flat target sharing | Review exact live behaviour and terms |
| Marked Split Pay | Shared checkout links and contribution target | Purchase-unit pricing with tier-dependent rebate entitlement | Review documentation and implementation status |
| Sutra | Multi-party purchase coordination and approvals | Narrow on-chain tier settlement and explicit direct claim primitives | Verify implementation details |
| CircleBuy / ArcBuy | Group/volume purchasing, collateral and delivery rules | Minimal uniform-price settlement designed for low-risk merchant pilots | Identify precisely which overlap remains |
| Group/Buy | Group volume negotiation and dynamic buyer prices | Published non-negotiable terms rather than negotiation | Identify actual overlapping logic |

**Starting URLs:**

- https://github.com/kravadk/Qantara
- https://devpost.com/software/ripplit
- https://marked.money/docs
- https://github.com/Soham109/sutra
- https://github.com/thapld/CircleBuy
- https://devpost.com/software/group-buy-zrj4si

These links are research leads, not endorsements or a legal/non-infringement opinion. Recheck the sources and state what is proved. Do not copy proprietary source, assets or wording.

## 3. Verifiable differentiation checklist

An implementation does **not** pass the originality gate merely because it has a checkout URL or a discount progress bar. It must actually have:

1. Merchant-defined immutable product hash, payment token, payout recipient, quantity and deadlines.
2. Quantity thresholds and prices stored/validated on-chain.
3. Quantity-based deposits, not arbitrary amount contributions.
4. The same final per-unit clearing price for all accepted buyers.
5. Mathematically exact independent rebate and refund entitlements.
6. An acceptance window, strict timeout and permissionless buyer claims.
7. Accurate publicly reproducible receipt/accounting views.
8. A merchant workflow that demonstrates why this is preferable to collecting funds manually.

Explain what still is not novel in `docs/ORIGINALITY.md`; direct competitor similarity must remain visible even if uncomfortable.

## 4. Initial beachhead

Focus on crypto-native sellers of repeatable digital products/services whose delivery process they control: community learning events, digital bundles, workshop seats, and other quantity-discountable offers. Do not imply on-chain delivery guarantees, no-shipping risk or platform escrow arbitration. Some software licences may have restrictions on resale or bulk distribution; merchants must own the relevant rights.

A candidate merchant should be willing to identify itself through a public wallet, agree to an actual schedule of volume discounts, accept QUSDC and explain fulfilment. The team must not mint fake merchants or inflate customer traction through self-funded wallet clusters.

## 5. Customer discovery questions

Use at least two independently contacted merchants if feasible. Record date, communication method, product, requested minimum purchase, actual threshold discount, QIE token familiarity, anticipated number of buyers, delivery process and barriers. Ask:

- Do you already offer volume discounts? How are they calculated and enforced?
- Who would use a group checkout rather than pay independently?
- Are you prepared to accept QUSDC specifically, not generic USD or USDC on another chain?
- Can customers reasonably obtain the payment token and native QIE gas?
- How do you deliver and resolve problems after financial acceptance?
- Would you issue a second offer if the first succeeds?

Use permissioned quotations only. Avoid storing customer contact information in public repository files.

## 6. Metrics with honest definitions

| Metric | Definition | Caveat |
|---|---|---|
| Orders created | Distinct confirmed `OrderCreated` events on a named chain | Not merchant adoption |
| Distinct merchants | Distinct on-chain creators of orders | Wallets are not unique people |
| Paying wallets | Distinct wallets with confirmed deposits | Team QA wallets must be separately labelled |
| Payment volume | Sum of confirmed credited deposits in QUSDC base units | Not revenue or completed deliveries |
| Accepted-order volume | Cleared merchant entitlements for financially accepted orders | Not fulfilled volume |
| Claimed proceeds | On-chain merchant withdrawals with successful receipts | Distinct from available entitlements |
| Claimed rebates/refunds | Successfully transferred on-chain amounts | Not automatically paid until claimed |
| Repeat merchants | Merchant wallets with more than one real offer | Identity ambiguity remains |
| Genuine merchant feedback | Independently sourced survey/interview | Self-report, not on-chain proof |

Show Testnet and Mainnet separately. Mainnet development/canary wallets must not be counted as independent user acquisition. Use reproducible event-based queries and documented filters.

## 7. Commercial model and viability

The v1 smart contract charges **zero protocol fees**. Do not introduce monetisation that undermines the immutable financial rules before the hackathon release. Evaluate a future transparent merchant fee or SaaS integration service only after feedback, legal review and demonstrable repeat usage. A zero-cost Cloudflare stack does not eliminate gas, bridging, tokens, customer support or security review costs.

**Critical commercial risks:** small QUSDC user base, acquiring QIE for gas, bridging friction, off-chain delivery, merchant trust, consumer law, and competing with easier bank-transfer/card workflows. Record these risks rather than converting them into marketing claims.

## 8. Brand and intellectual property

COTALLY is a working title. Similar names are used by other software projects. Before acquiring a domain, claiming an exclusive brand or publishing a formal commercial identity, perform a fresh trademark/domain search. Do not make up trademark-clearance results.

## 9. Commercial validation gate

- Strong demo: at least one clearly described merchant use case with an offer that makes economic sense.
- Better evidence: actual permissioned merchant conversations and genuine Testnet trials.
- Stronger Mainnet evidence: independent small purchases with proof, not just team-funded canary loops.
- No adoption claim: absence of merchant/customer evidence is a candid product-market-fit blocker, **not** a reason to fabricate metrics.
