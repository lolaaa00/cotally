# Originality and competitive position

COTALLY is **not** the first group-payment, group-buying or escrow protocol, on QIE or anywhere else. This page states what overlaps, what COTALLY contributes, and what remains non-unique. Competitor descriptions come from public pages read on 20 Nov 2026. Where a source was not read or did not state a feature, we say so. No code, branding or copy was taken from any of these projects.

## Five things that get confused

| Pattern | Who pays what | How the price is set | What happens on failure |
|---|---|---|---|
| **Collective invoice contributions** | Payers chip in arbitrary amounts toward a fixed invoice total | Fixed total; no unit concept | Product-specific |
| **Shared payment link** | One link, many payers; each pays a share or the full amount | Flat price | Usually manual refunds |
| **Group purchasing with volume discounts** | Organiser aggregates demand and negotiates or collects | Often negotiated or recalculated off-chain | Often organiser-managed |
| **Merchant-committed procurement offer** | Merchant pre-commits a public price schedule before anyone pays | Published schedule | Depends on enforcement |
| **COTALLY** | Each buyer deposits `base price × units` independently | An immutable on-chain tier schedule applied to the **final funded quantity**, giving one **uniform clearing price** for every buyer | Permissionless, full, per-buyer refund claims if the minimum is missed or the merchant does not accept in time |

## Competitor matrix

| Project | Overlapping primitives | Not stated / differs | Source status |
|---|---|---|---|
| **Qantara** (QIE) | QIE-native payments; `QantaraMultiPay` "collective invoices"; `BuyerEscrow` (buyer confirms release, merchant claims after timeout, optional arbiter); `MilestoneEscrow`; splits; QUSDC support | Quantity tiers, uniform clearing price, per-buyer rebates and MultiPay failure refunds were not stated in the README we read. We did not read contract source. Escrow there is buyer-confirmation based, not quantity-triggered pricing. | README read (partially verbatim) |
| **CircleBuy / ArcBuy** (Arc testnet) | Group buying with volume discounts; buyer deposits; refunds on deadline expiry | Organiser stakes collateral; multi-phase deposit/final payment; logistics oracle and dispute window. Tier mechanics not detailed in the README. | README read |
| **Group/Buy** (Devpost) | Group volume purchasing (per project title) | Page returned HTTP 403, so details are unknown | Not read |
| **Ripplit, Marked Split Pay, Sutra** | Multi-payer checkout, contribution targets, expiry refunds (per spec research leads) | Not re-verified in this session | Not read |

## What COTALLY actually contributes (implemented and tested)

0. **Merchant pricing check.** Before publishing, every reachable quantity is evaluated for economic cliffs (one more buyer lowering revenue or, with private costs, profit) and the smallest valid correction is proposed. We have not seen this in the group-buying or escrow products listed above.
1. **Unit commitments, not amount contributions.** Every deposit is exactly `baseUnitPrice × units`. There are no arbitrary amounts.
2. **On-chain tier schedule.** Up to 8 strictly increasing thresholds with strictly decreasing prices are validated and stored in the contract at creation and cannot be changed afterwards.
3. **Uniform clearing price.** At acceptance, the price for the final funded quantity is fixed once, and every buyer pays it.
4. **Conservation by construction.** `totalDeposits = units × clearing + Σ rebates`. This is proven by 60×120-step differential fuzzing against an independent model, not just asserted.
5. **Anti-gaming close rule.** Funding closes only at the deadline or when the order sells out. The merchant cannot close early to lock in a worse tier.
6. **Acceptance window with automatic failure.** If the merchant misses the window, everyone can refund. Nobody, including the merchant, an admin or the API, can block a claim.
7. **Pull settlement with no admin.** There is no owner, no upgrade path, no sweep and no fee. Proceeds can only go to the immutable payout address.
7a. **Exposure limits against token risk.** Immutable per-order and total caps, and refusal of new deposits while the contract is short, in response to QUSDC's issuer burn authority.
8. **Hash-committed description.** RFC 8785 canonical JSON is hashed on-chain, and the browser re-verifies the stored text against that hash.

## What is not unique

- Escrow, deadline refunds, group discounts and payment links all exist elsewhere, including on QIE.
- Tiered or volume pricing is a standard commercial idea.
- Pull-payment and checks-effects-interactions patterns are standard Solidity practice.
- The particular combination may exist in projects we did not review. We claim no "first" and no novelty certificate.

Our claim is narrower. COTALLY is a working, tested and Mainnet-deployed implementation of merchant-committed, quantity-triggered uniform pricing, with a merchant-side check that warns merchants wherever a volume discount would cost them money (advisory, not enforced on-chain), and exact individual rebates and refunds on QIE.
