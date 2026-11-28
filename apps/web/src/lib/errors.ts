import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, InsufficientFundsError } from "viem";

const CONTRACT_ERRORS: Record<string, string> = {
  InvalidStatus: "The order is not in a state that allows this action. Refresh to see the latest on-chain status.",
  ExceedsCapacity: "Not enough units remain — another buyer may have just joined. Refresh and choose a smaller quantity.",
  InvalidUnits: "Choose at least one unit.",
  UnsupportedTokenBehaviour: "The token transferred a different amount than expected. The deposit was rejected.",
  NotMerchant: "Only the merchant wallet that created this order can do this.",
  AlreadyContributed: "This order already has contributions, so it can no longer be cancelled.",
  AlreadyClaimed: "This entitlement has already been claimed.",
  NoPosition: "This wallet has no position in this order.",
  NothingToClaim: "There is nothing to claim: no discount tier was reached, so your rebate is zero.",
  OrderNotFound: "This order does not exist on this contract.",
  InvalidFundingDeadline: "Funding deadline is outside the allowed window (60 seconds to 30 days from now).",
  InvalidAcceptanceDeadline: "Acceptance deadline must be 60 seconds to 7 days after the funding deadline.",
  InvalidTierThreshold: "Tier thresholds must strictly increase and lie between minimum and maximum units.",
  InvalidTierPrice: "Tier prices must be positive and strictly decrease below the base price.",
  InvalidTierCount: "Use between 1 and 8 discount tiers.",
  InvalidBasePrice: "Base price is invalid.",
  InvalidUnitBounds: "Minimum/maximum units are invalid.",
  InvalidPayoutRecipient: "Payout address is invalid.",
  InvalidOfferHash: "Offer hash is missing.",
  ERC20InsufficientBalance: "Your token balance is too low for this deposit.",
  ERC20InsufficientAllowance: "Token allowance is too low. Approve the exact amount first.",
  SafeERC20FailedOperation: "The token transfer failed.",
  ReentrancyGuardReentrantCall: "Reentrant call rejected.",
  OrderDepositCapExceeded: "Base price × maximum units is above this deployment's per-order limit. Lower the price or the maximum units.",
  LiabilityCapExceeded: "COTALLY's total deposit limit for this deployment is reached. Try fewer units, or wait until other orders settle.",
  PoolInsolvent: "New deposits are paused: the contract holds fewer tokens than it owes (for example after a token-issuer burn). Existing claims are unaffected by this check.",
};

export type FriendlyError = { kind: "rejected" | "gas" | "revert" | "network" | "unknown"; message: string; detail?: string };

export function friendlyError(e: unknown): FriendlyError {
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError) || /rejected|denied|4001/i.test(e.shortMessage)) {
      return { kind: "rejected", message: "You cancelled the request in your wallet. Nothing was sent." };
    }
    if (e.walk((x) => x instanceof InsufficientFundsError) || /insufficient funds/i.test(e.message)) {
      return { kind: "gas", message: "Not enough native QIE to pay the network fee. Top up native QIE in this wallet and retry." };
    }
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && CONTRACT_ERRORS[name]) return { kind: "revert", message: CONTRACT_ERRORS[name]!, detail: name };
      return { kind: "revert", message: revert.reason ?? "The contract rejected this transaction.", detail: name };
    }
    if (/fetch|network|timeout|HTTP request failed/i.test(e.message)) {
      return { kind: "network", message: "Could not reach the QIE RPC. Your transaction status is unknown — check the explorer before retrying." };
    }
    return { kind: "unknown", message: e.shortMessage };
  }
  return { kind: "unknown", message: e instanceof Error ? e.message : "Unexpected error" };
}
