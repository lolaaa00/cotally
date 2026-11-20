# UX Specification and Design System

**Product:** COTALLY | **Status:** normative v1 user experience specification | **Date:** 18 November 2026

## 1. Product experience thesis

COTALLY is a credible procurement product, not a generic crypto dashboard. Every screen must answer: *Who is the merchant? What exactly am I committing to? What is the maximum amount I will pay? Which terms can change? When can I get my funds back?* Financial clarity outranks decoration.

The initial visual direction is clean, confident and commerce-oriented: generous whitespace; restrained dark ink, off-white and a single accessible accent; neat financial tables; compact transaction feedback; mobile-first checkout; no speculative social proof or made-up metrics. Use Tailwind CSS and shadcn/ui, with accessible design tokens and reusable form, modal, toast, table, badge and dialog components. Do not hardcode a colour scheme that fails WCAG AA contrast.

## 2. Information architecture and static-export constraints

| Route | Audience | Essential content | Required action |
|---|---|---|---|
| `/` | All | Value proposition; two-sided flow; risk disclosure; real recent offers or honest empty state | Explore, create |
| `/explore` | Buyers | Queryable/paginated authentic offer list, clearly showing indexer freshness | Open order |
| `/create` | Merchants | Product metadata, tier builder, payout terms, deadlines, exact signing review | Create on-chain |
| `/order?id={chain}:{orderId}` | Buyers | Actual contract terms, committed metadata verification, price calculator, live funding | Approve, join, claim when eligible |
| `/dashboard` | Wallet holders | Created orders, funded positions, merchant and buyer claim paths | Review and withdraw |
| `/receipt?id={chain}:{orderId}` | Anyone | Chain contract identity, funding, final price, entitlements and explorer evidence | Independently verify |
| `/help` | All | Explain deposit, tier, acceptance, rebate, expiry and delivery limitations | Learn |
| `/terms` | All | No delivery guarantee; token and chain risks; merchant responsibilities | Read |
| `/privacy` | All | Wallet, indexer and metadata collection disclosure | Read |
| `/status` | All | Chain connectivity, API/indexer lag and known degradation | Refresh |

Use **Next.js App Router with static export**. Dynamic order identities live in URL query parameters, never unsupported unbounded `[id]` routes. All wallet-sensitive pages are client components. Direct navigation, reload, share links and browser history must work.

## 3. Design tokens and components

- Define spacing on a consistent 4/8px rhythm; card corners and borders subdued, not artificially layered.
- Responsive widths: 320px minimum without horizontal financial overflow; 360/390px phone, tablet 768px and desktop 1280px check points.
- Typography: readable body, compact tabular numbers, monospace only for addresses/hashes; use native locale for display but **bigint** for arithmetic.
- Token amount display: show QUSDC precision appropriately, with a way to inspect the exact base-unit amount and any truncation. No misleading rounding.
- Never use colours alone to convey risk, failure, success or pending state; pair with plain-language labels and icons.
- Error, success and loading components must be keyboard accessible and announced to assistive technology.
- A connected wallet is not proof of merchant reputation. No shield/check identity icon without validated external evidence.

## 4. Merchant offer creation flow

**Step 1: Product.** Title, description, product kind, quantity unit, fulfilment terms, optional image URL, merchant acknowledgement of delivery responsibility. Validate and sanitise input; do not ingest personal delivery details.

**Step 2: Pricing.** Base price in QUSDC, min/max units, sorted quantity thresholds with strictly decreasing positive prices. Show an exact table and example rebates. Explain base price is the amount deposited up front.

**Step 3: Timing.** Funding deadline, acceptance deadline, UTC plus user-local display, exact cutoff behaviour. Explain an offer that reaches capacity closes early and can be accepted at that time. Enforce `acceptanceDeadline > fundingDeadline` and contract limits.

**Step 4: Payout.** Immutable payout wallet. Explain funds reach the recipient only after merchant acceptance and explicit withdrawal. Warn on address mismatch and require confirmation of a nonzero wallet.

**Step 5: Final review.** Display network ID and full contract address, token contract, merchant signer, quote metadata hash, complete price table, max quantity, exact deadlines, payout and all immutable terms. Acknowledge that cancellation after a buyer joins is forbidden.

**Step 6: Sign.** Ask wallet to send `createOrder`. Show pending and replacement states; consume order ID only from a successful verified receipt and matching `OrderCreated` event. Never show a fake success screen after transaction submission alone.

**Step 7: Share.** Give canonical URL and explorer link; if metadata API fails, provide a valid on-chain order link while honestly labelling metadata as unavailable.

## 5. Buyer checkout flow

The top of the checkout must show merchant address, offer description and verification status, chain, token, maximum per-unit price, total deposit at selected quantity, remaining units, current **provisional** discounted tier, next threshold, deadline and settlement/refund limitation.

Buyer workflow:

1. Connect an injected wallet and verify chain, contract, token and allowance.
2. Select a positive integer quantity not greater than remaining capacity.
3. Calculate deposit as exact `quantity × base price` using bigint token base units.
4. Show a final review with maximal upfront spend, provisional price, potential rebate and QIE gas estimate.
5. If allowance insufficient, request **exact approval** unless provider limitations require a documented safe alternative; wait for confirmed approval receipt.
6. Re-read order status, capacity, balance and allowance before joining; call `joinOrder`; handle potential concurrency reverts cleanly.
7. Wait for a successful contribution receipt, then direct-read buyer position and contract totals. Only then show funded status.
8. Show individual claim actions after a valid accepted or failed state, independent of API health.

**Boundary microcopy:** 'Your deposit is X QUSDC. The discount is provisional until funding closes and the merchant accepts. You may have to return to claim a rebate or refund, which requires QIE gas. Merchant acceptance does not confirm delivery.'

## 6. Derived status language

| On-chain status | Headline | Allowed actions | Never say |
|---|---|---|---|
| OPEN | Funding in progress | Join if capacity available | 'Your discount is guaranteed' |
| AWAITING_ACCEPTANCE | Minimum met; awaiting merchant | Merchant can accept; buyer watches | 'Purchase completed' |
| ACCEPTED | Order financially accepted | Merchant proceeds; buyer rebates | 'Items delivered' |
| FAILED_MINIMUM | Minimum was not reached | Buyer full refund | 'Funds automatically returned' if claims are pull-based |
| FAILED_ACCEPTANCE | Merchant did not accept in time | Buyer full refund | 'Merchant refunded buyers' |
| CANCELLED | Offer cancelled before contributions | No money claims | 'Buyers were refunded' |

At max capacity, the order may leave OPEN before the funding deadline. Display this as 'Sold out; now eligible for merchant acceptance', not as automatically settled.

## 7. Transaction feedback matrix

| Event | UI requirement |
|---|---|
| Wallet unavailable | Install/use compatible injected wallet; permit read-only browsing |
| Wrong chain | Show exact expected chain, switch/add-network action and failure guidance |
| Signature rejected | Informational, no state-change claim |
| Approval pending | Button disabled or guarded; show explorer link where available |
| Approval reverted | Explain and offer safe retry; do not proceed to join |
| Contribution pending | Show pending hash; persist minimal local pending reference across reloads |
| Receipt succeeded | Re-read post-state and reconcile expected event and position |
| Receipt failed | Clear error and no 'funded' banner |
| Transaction replaced | Track replacement receipt; do not treat old hash as confirmed |
| RPC failure | Unknown/pending state; retry from chain, never invent finality |
| API down | Chain-based money UI still available; metadata/index freshness warning |
| Claim transaction success | Re-read claimed state and balance or event evidence |

## 8. Accessibility, usability and acceptance

- Meet WCAG 2.2 AA where practical: forms labels, errors, focus, adequate contrast, keyboard dialogs, table headings and reduced-motion handling.
- Playwright checks at 360px, 768px, 1280px; test browser back/refresh, stale order IDs, missing metadata and chain switching.
- Every actionable control must work; no dead buttons. Every product claim must be supported by actual implementation.
- Include a straightforward public walkthrough for a first-time buyer without forcing wallet connection to view a quote.
- Initial product can use brand-neutral placeholders for product *illustrations*, but never fabricate merchants, customer reviews, purchases or traction.
- The completed design must be reviewed manually by a developer on at least one mobile browser and one desktop browser, with screenshots stored only if actually captured.

## 9. Definition of UX complete

All P0 routes load directly on static hosting, wallet user journeys work against local EVM and (if funded) QIE Testnet, approved/failed transactions show accurate statuses, all receipts provide real chain references, and missing API, metadata or wallet capabilities degrade gracefully. Production checkout must not appear available on an unverified Mainnet deployment.
