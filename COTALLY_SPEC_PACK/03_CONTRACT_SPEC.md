# Smart Contract Functional Specification

**Normative contract:** `CotallyOrders.sol` | **Target asset:** approved six-decimal ERC-20 | **Release:** v1 | **Status:** pre-code specification

This document prevails over ambiguous lifecycle language elsewhere. Implementation must be justified by state-machine tests and payment conservation properties.

## 1. Security and economic model

One immutable, non-upgradeable contract is deployed per network with a single **immutable payment token**. A merchant creates an offer with a fixed payout recipient and price schedule. Buyers deposit tokens to reserve quantities. The contract never transfers funds because of an API instruction or an administrative decision. It pays (a) a successful order's merchant entitlement, (b) individual buyer rebate entitlements, or (c) a failed order's full individual refund entitlements. No platform fee in v1.

**Not fulfilled by the contract:** physical delivery, identity verification, a dispute tribunal, governance resolution or service quality.

## 2. Suggested Solidity types

```solidity
struct Tier {
    uint32 thresholdUnits;
    uint128 pricePerUnit;
}

struct Order {
    address merchant;
    address payoutRecipient;
    bytes32 offerHash;
    uint128 baseUnitPrice;
    uint32 minUnits;
    uint32 maxUnits;
    uint64 fundingDeadline;
    uint64 acceptanceDeadline;
    uint32 totalUnits;
    uint256 totalDeposits;
    uint128 clearingPrice; // assigned only on acceptance
    bool accepted;
    bool cancelled;
    bool merchantClaimed;
}

struct BuyerPosition {
    uint32 units;
    uint256 deposited;
    bool rebateClaimed;
    bool refundClaimed;
}
```

Types are illustrative; the agent must examine storage/gas and overflow bounds. Tiers should be stored on-chain, bounded in count, so all settlement prices can be computed without trusting the API. All amounts are integer token base units.

## 3. Hard validation rules

- Merchant equals the actual transaction signer (`msg.sender`); payout address nonzero; offer hash nonzero.
- `baseUnitPrice > 0`, `1 <= minUnits <= maxUnits <= 10,000`, `1 <= tiers.length <= 8`.
- Thresholds strictly increase and each lies between `minUnits` and `maxUnits` inclusive. Each tier price is strictly lower than the preceding price (initially base price), strictly greater than zero.
- `fundingDeadline` is at least **60 seconds** and at most **30 days** after the creation block timestamp; `acceptanceDeadline` is later than `fundingDeadline` by at least **60 seconds** and at most **7 days**. UI should recommend longer realistic merchant periods; the contract's 60-second minimum exists for bounded Testnet integration without unrealistic waiting.
- `units > 0`; buyer quantity plus current funded units must not exceed max quantity. A wallet may join multiple times; deposits and unit positions accumulate.
- Multiplication must be checked, including aggregation into stored integer types; erroneous or overflowing inputs revert.
- Only the fixed allowlisted payment token is used; reject fee-on-transfer/deflationary behaviour by comparing the contract's balance before and after each contribution.
- Reject zero value contribution, wrong state, expired funding, cancellation and invalid claim state with specific custom errors.

## 4. Status function and boundaries

Let `closed = block.timestamp >= fundingDeadline || totalUnits == maxUnits`.

| Condition evaluated in order | Derived status |
|---|---|
| `cancelled` | `CANCELLED` |
| `accepted` | `ACCEPTED` |
| `!closed` | `OPEN` |
| `closed && totalUnits < minUnits` | `FAILED_MINIMUM` |
| `closed && totalUnits >= minUnits && block.timestamp < acceptanceDeadline` | `AWAITING_ACCEPTANCE` |
| `closed && totalUnits >= minUnits && block.timestamp >= acceptanceDeadline` | `FAILED_ACCEPTANCE` |

**Boundary requirements:** `joinOrder` allowed only when `block.timestamp < fundingDeadline` and `totalUnits < maxUnits`. It is therefore forbidden at the exact funding deadline. `acceptOrder` allowed only when `closed`, min met and `block.timestamp < acceptanceDeadline`, including early close when max is reached. `claimRefund` allowed in either failed state, never `AWAITING_ACCEPTANCE` or `ACCEPTED`. Acceptance at exact acceptance deadline fails. A buyer who joins at capacity must not be able to join again.

A filled-to-max order may be accepted before the originally published funding deadline; this is an explicit offer rule and must be visible to buyers. No other early close is allowed.

## 5. Clearing-price algorithm

Start with `price = baseUnitPrice`. For sorted tiers, if `totalUnits >= tier.thresholdUnits`, assign `price = tier.pricePerUnit`; otherwise stop. The final price is assigned on `acceptOrder()` and cannot change afterwards.

For each buyer `i` with units `q_i`:

- Deposit `D_i = q_i × baseUnitPrice`.
- If accepted: buyer final cost `C_i = q_i × clearingPrice`; rebate `R_i = D_i − C_i`.
- Merchant entitlement `M = totalUnits × clearingPrice`.
- At acceptance, assert `totalDeposits = M + sum_i R_i` mathematically from the conserved per-unit price. **Do not loop over buyers on-chain to prove this; property tests must verify the identity.**
- If failed: buyer refund `F_i = D_i`; merchant entitlement zero.

All deposits, merchant claims, rebate/refund claims and cumulative claimed amounts must reconcile exactly. Refunding requires no fee or deduction.

### Example

Base price 100,000,000 base units (100 QUSDC), five buyers each buying one unit; a tier at five units sets 90,000,000 units. Deposits sum to 500,000,000 base units; merchant entitlement 450,000,000; aggregate rebates 50,000,000; each rebate 10,000,000. A different token-decimal assumption breaks this example and is forbidden.

## 6. Function requirements

### `createOrder(args, tiers) -> orderId`

- Merchant must be `msg.sender`; validate terms, hash, payout recipient and tier sequence.
- No tokens change hands on creation. Store order and tiers; increment monotonic order ID.
- Emit `OrderCreated` with ID, merchant, fixed payout recipient, offer hash, price and deadline summary. Indexed fields should enable efficient log scans.
- Payment token is contract-wide immutable, not chosen by each merchant.

### `joinOrder(orderId, units)`

- Validate funding open, quantity available, amount and balance delta.
- Transfer exact `baseUnitPrice × units` via `SafeERC20.safeTransferFrom`; reject if tokens actually received differ.
- Update the specific wallet's units/deposit, order totals and emit `OrderJoined` after successful transfer and accounting.
- Guard reentrancy. No approval is performed by the contract; buyer controls wallet approval.

### `acceptOrder(orderId)`

- Only original merchant may accept, never arbitrary profile owner or mutable payout wallet.
- Funding closed (at max or deadline), minimum met, not cancelled, not previously accepted, acceptance deadline not reached.
- Calculate clearing price once, set accepted flag, calculate merchant entitlement by multiplication, emit `OrderAccepted` including total units and clearing price.
- This operation **does not transfer funds**. Merchant must call claim separately.

### `claimMerchantProceeds(orderId)`

- Require accepted and not previously claimed; sender may be merchant or another caller, but transfer must go **only to immutable `payoutRecipient`**. Prefer allowing anyone to trigger payment to that address to avoid stranded proceeds if merchant wallet inaccessible; document choice, test adversarial callers.
- Mark claimed before `safeTransfer`; guard reentrancy. Do not transfer rebates.
- Emit `MerchantProceedsClaimed(orderId, recipient, amount)`.

### `claimRebate(orderId)`

- Require accepted, positive buyer position, not already claimed; only send to the position's wallet. Prefer `msg.sender` as beneficiary and do not accept arbitrary recipient.
- Rebate can be zero if no tier applies. For zero amount, either cleanly mark as claimed without transfer or return zero as claimable and reject claim; document and test consistent behaviour.
- Mark claimed before external token transfer; emit `RebateClaimed` when positive.

### `claimRefund(orderId)`

- Require `FAILED_MINIMUM` or `FAILED_ACCEPTANCE`, positive caller position and not previously claimed.
- Transfer exactly the caller's total deposit; mark claimed first; emit `RefundClaimed`.
- No merchant consent, API availability or admin privilege required.

### `cancelOrder(orderId)`

- Only merchant, only when the order is still open and `totalUnits == 0`; irreversible. No buyer money exists; emit cancellation.

### Read methods

`getOrder`, `getBuyerPosition`, `getStatus`, `getTiers`, `getClearingPrice` (accepted only or distinguish provisional), `getClaimableRebate`, `getClaimableRefund`, `getMerchantClaimableProceeds`, `paymentToken`. Do not expose a 'final price' before it is fixed.

## 7. Accounting invariants and property checks

For any order `o`:

1. `totalUnits = Σ buyer.units` over all successful joins (off-chain model, events, or test harness).
2. `totalDeposits = totalUnits × baseUnitPrice` if all joins receive exact amounts.
3. In an accepted order, `totalDeposits = merchantEntitlement + Σ buyerRebateEntitlements`.
4. In a failed order, `totalDeposits = Σ buyerRefundEntitlements`.
5. `totalDeposits = totalClaimed + outstandingEntitlements` where claimed and outstanding are consistent with state.
6. Nobody claims more than their entitlement, or both a rebate and refund for one order.
7. Merchant can claim at most once; every buyer can claim each eligible category at most once.
8. Contract token balance is **at least** sum of outstanding contract liabilities over all orders. It can be greater due to unsolicited transfers; the surplus does not belong to an arbitrary caller and cannot be swept as if it were a buyer deposit.
9. Operations in order A never change entitlements in order B.
10. All status transitions are monotone once accepted, cancelled or expired; no reopening.

Use handler-driven stateful fuzzing, randomised model comparison and explicit fixed regression fixtures.

## 8. Reentrancy and unusual token behaviour

Use OpenZeppelin `SafeERC20` and `ReentrancyGuard` on join and claims. Maintain state changes before outbound claim transfers. Test a token that attempts callbacks and a token that charges transfer fees; reject fee-on-transfer on join. A production token may change administrative behaviour, so successful mock testing cannot prove all Mainnet properties.

The v1 contract should have no owner-only withdrawal, no upgrade and no admin-settable token or price. If a new-contributions emergency stop is added, its authority must be explicit, minimal, unable to affect claims or change financial terms, independently tested and disclosed; this is **not** required for P0 and must not be silently introduced.

## 9. Required events

`OrderCreated`, `OrderJoined`, `OrderAccepted`, `MerchantProceedsClaimed`, `RebateClaimed`, `RefundClaimed`, `OrderCancelled` with indexed order and/or wallet fields. Avoid personally identifying information. Events are projections, not independent proof that receipt status is successful; indexer must confirm the transaction and relevant contract state.

## 10. Contract release checklist

- Source compiled at pinned compiler/version/settings and tested locally.
- All functions have negative cases and event tests.
- Pricing tiers and financial invariants fuzzed.
- Reentrancy, repeat claims, bad recipients, fee-on-transfer, wrong chain and token failure paths covered.
- `MockQUSDC` and all mint methods absent from Mainnet deployment manifest.
- Exact payment token and constructor values verified for each chain.
- Slither findings triaged; no unresolved high/critical fund-safety bug.
- Testnet funded, accepted and failed lifecycle transactions verified when actual funded signer exists.
- No claim of audit or Mainnet safety without further review and canary.
