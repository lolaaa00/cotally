"use client";
import { useQueries, useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { cotallyOrdersAbi, erc20Abi } from "@cotally/chain";
import { STATUS_KEYS, type PriceTier, type StatusKey } from "@cotally/shared";
import type { Address, Hex, PublicClient } from "viem";
import { deploymentFor } from "@/lib/config";

export type VerifiedDeployment =
  | { state: "loading" }
  | { state: "disabled"; reason: string }
  | { state: "failed"; reason: string }
  | { state: "verified"; orders: Address; token: Address; decimals: number; symbol: string };

/** Runtime gate for financial actions: configured contract has code, its immutable token matches config, decimals = 6. */
export function useVerifiedDeployment(chainId: number | undefined) {
  const dep = deploymentFor(chainId);
  const client = usePublicClient({ chainId: chainId as never });
  return useQuery<VerifiedDeployment>({
    queryKey: ["verified-deployment", chainId, dep?.ordersAddress, dep?.tokenAddress],
    enabled: Boolean(client),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      if (!dep) return { state: "disabled", reason: "Unsupported network" };
      if (!dep.financialActionsEnabled || !dep.ordersAddress || !dep.tokenAddress) return { state: "disabled", reason: dep.disabledReason ?? "Disabled" };
      const c = client as PublicClient;
      const [chainIdLive, code] = await Promise.all([c.getChainId(), c.getCode({ address: dep.ordersAddress })]);
      if (chainIdLive !== dep.chainId) return { state: "failed", reason: `RPC reports chain ${chainIdLive}, expected ${dep.chainId}` };
      if (!code || code === "0x") return { state: "failed", reason: "No contract bytecode at the configured COTALLY address" };
      const token = await c.readContract({ address: dep.ordersAddress, abi: cotallyOrdersAbi, functionName: "paymentToken" });
      if (token.toLowerCase() !== dep.tokenAddress.toLowerCase()) return { state: "failed", reason: "Contract payment token does not match the configured token" };
      const [decimals, symbol] = await Promise.all([
        c.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }),
        c.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }).catch(() => "?"),
      ]);
      if (decimals !== 6) return { state: "failed", reason: `Token reports ${decimals} decimals; COTALLY requires 6` };
      return { state: "verified", orders: dep.ordersAddress, token, decimals, symbol };
    },
  });
}

export type OrderView = {
  chainId: number;
  orderId: bigint;
  contract: Address;
  merchant: Address;
  payoutRecipient: Address;
  offerHash: Hex;
  baseUnitPrice: bigint;
  minUnits: number;
  maxUnits: number;
  fundingDeadline: bigint;
  acceptanceDeadline: bigint;
  totalUnits: number;
  totalDeposits: bigint;
  clearingPrice: bigint;
  merchantEntitlement: bigint;
  totalWithdrawn: bigint;
  accepted: boolean;
  cancelled: boolean;
  merchantClaimed: boolean;
  createdAt: bigint;
  tiers: PriceTier[];
  status: StatusKey;
  currentPrice: bigint;
  priceIsFinal: boolean;
  chainTime: bigint;
  readAtBlock: bigint;
  /** Contract-wide backing: token balance vs recorded liabilities, and the deployment's exposure caps. */
  pool: { balance: bigint; liabilities: bigint; deficit: bigint; maxTotalLiabilities: bigint };
};

export type BuyerView = {
  units: number;
  deposited: bigint;
  rebateClaimed: boolean;
  refundClaimed: boolean;
  claimableRebate: bigint;
  claimableRefund: bigint;
  tokenBalance: bigint;
  allowance: bigint;
  nativeBalance: bigint;
};

export async function readOrderView(client: PublicClient, chainId: number, contract: Address, orderId: bigint): Promise<OrderView> {
  const block = await client.getBlock();
  const opts = { address: contract, abi: cotallyOrdersAbi, blockNumber: block.number } as const;
  const [o, tiers, status, price, solv, maxTotal] = await Promise.all([
    client.readContract({ ...opts, functionName: "getOrder", args: [orderId] }),
    client.readContract({ ...opts, functionName: "getTiers", args: [orderId] }),
    client.readContract({ ...opts, functionName: "getOrderStatus", args: [orderId] }),
    client.readContract({ ...opts, functionName: "getClearingPrice", args: [orderId] }),
    client.readContract({ ...opts, functionName: "solvency" }),
    client.readContract({ ...opts, functionName: "maxTotalLiabilities" }),
  ]);
  return {
    chainId,
    orderId,
    contract,
    merchant: o.merchant,
    payoutRecipient: o.payoutRecipient,
    offerHash: o.offerHash,
    baseUnitPrice: o.baseUnitPrice,
    minUnits: o.minUnits,
    maxUnits: o.maxUnits,
    fundingDeadline: o.fundingDeadline,
    acceptanceDeadline: o.acceptanceDeadline,
    totalUnits: o.totalUnits,
    totalDeposits: o.totalDeposits,
    clearingPrice: o.clearingPrice,
    merchantEntitlement: o.merchantEntitlement,
    totalWithdrawn: o.totalWithdrawn,
    accepted: o.accepted,
    cancelled: o.cancelled,
    merchantClaimed: o.merchantClaimed,
    createdAt: o.createdAt,
    tiers: tiers.map((t) => ({ thresholdUnits: t.thresholdUnits, pricePerUnit: t.pricePerUnit })),
    status: STATUS_KEYS[Number(status)]!,
    currentPrice: price[0],
    priceIsFinal: price[1],
    chainTime: block.timestamp,
    readAtBlock: block.number,
    pool: { balance: solv[0], liabilities: solv[1], deficit: solv[2], maxTotalLiabilities: maxTotal },
  };
}

export function useOrder(chainId: number | undefined, orderId: bigint | undefined) {
  const dep = deploymentFor(chainId);
  const client = usePublicClient({ chainId: chainId as never });
  return useQuery({
    queryKey: ["order", chainId, dep?.ordersAddress, orderId?.toString()],
    enabled: Boolean(client && dep?.ordersAddress && orderId),
    refetchInterval: 15_000,
    retry: 1,
    queryFn: () => readOrderView(client as PublicClient, chainId!, dep!.ordersAddress!, orderId!),
  });
}

/** Query options for one buyer's live position (shared by useBuyer and useBuyers so they share one cache entry). */
function buyerQuery(client: PublicClient | undefined, chainId: number | undefined, orderId: bigint | undefined, account: Address | undefined) {
  const dep = deploymentFor(chainId);
  return {
    queryKey: ["buyer", chainId, dep?.ordersAddress, orderId?.toString(), account] as const,
    enabled: Boolean(client && dep?.ordersAddress && dep?.tokenAddress && orderId && account),
    refetchInterval: 15_000,
    queryFn: async (): Promise<BuyerView> => {
      const c = client as PublicClient;
      const orders = dep!.ordersAddress!;
      const token = dep!.tokenAddress!;
      const [pos, claim, bal, allowance, native] = await Promise.all([
        c.readContract({ address: orders, abi: cotallyOrdersAbi, functionName: "getBuyerPosition", args: [orderId!, account!] }),
        c.readContract({ address: orders, abi: cotallyOrdersAbi, functionName: "getClaimableAmount", args: [orderId!, account!] }),
        c.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [account!] }),
        c.readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [account!, orders] }),
        c.getBalance({ address: account! }),
      ]);
      return {
        units: pos.units,
        deposited: pos.deposited,
        rebateClaimed: pos.rebateClaimed,
        refundClaimed: pos.refundClaimed,
        claimableRebate: claim[0],
        claimableRefund: claim[1],
        tokenBalance: bal,
        allowance,
        nativeBalance: native,
      };
    },
  };
}

export function useBuyer(chainId: number | undefined, orderId: bigint | undefined, account: Address | undefined) {
  const client = usePublicClient({ chainId: chainId as never }) as PublicClient | undefined;
  return useQuery<BuyerView>(buyerQuery(client, chainId, orderId, account));
}

/** Live positions for several orders, with the total a buyer can claim now. */
export function useBuyers(chainId: number | undefined, orderIds: bigint[], account: Address | undefined) {
  const client = usePublicClient({ chainId: chainId as never }) as PublicClient | undefined;
  const results = useQueries({ queries: orderIds.map((id) => buyerQuery(client, chainId, id, account)) });
  const loaded = results.every((r) => r.data);
  const claimable = results.filter((r) => r.data && r.data.claimableRebate + r.data.claimableRefund > 0n);
  const total = claimable.reduce((sum, r) => sum + r.data!.claimableRebate + r.data!.claimableRefund, 0n);
  return { loaded, total, ordersWithClaims: claimable.length, positions: results.map((r) => r.data) };
}
