import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { cotallyOrdersAbi } from "@cotally/chain";
import type { Rpc } from "./rpc.js";

export type LiveOrder = {
  merchant: string;
  payoutRecipient: string;
  offerHash: string;
  baseUnitPrice: string;
  minUnits: number;
  maxUnits: number;
  fundingDeadline: number;
  acceptanceDeadline: number;
  totalUnits: number;
  totalDeposits: string;
  clearingPrice: string;
  merchantEntitlement: string;
  totalWithdrawn: string;
  accepted: boolean;
  cancelled: boolean;
  merchantClaimed: boolean;
  status: number;
};

/** Direct contract read (2 eth_calls). Used for reconciliation and for the "live" half of receipts. */
export async function readOrder(rpc: Rpc, contract: string, orderId: bigint, blockTag: bigint | "latest" = "latest"): Promise<LiveOrder> {
  const [orderRaw, statusRaw] = await Promise.all([
    rpc.call(contract, encodeFunctionData({ abi: cotallyOrdersAbi, functionName: "getOrder", args: [orderId] }), blockTag),
    rpc.call(contract, encodeFunctionData({ abi: cotallyOrdersAbi, functionName: "getOrderStatus", args: [orderId] }), blockTag),
  ]);
  const o = decodeFunctionResult({ abi: cotallyOrdersAbi, functionName: "getOrder", data: orderRaw as Hex });
  const status = decodeFunctionResult({ abi: cotallyOrdersAbi, functionName: "getOrderStatus", data: statusRaw as Hex });
  return {
    merchant: o.merchant.toLowerCase(),
    payoutRecipient: o.payoutRecipient.toLowerCase(),
    offerHash: o.offerHash,
    baseUnitPrice: o.baseUnitPrice.toString(),
    minUnits: o.minUnits,
    maxUnits: o.maxUnits,
    fundingDeadline: Number(o.fundingDeadline),
    acceptanceDeadline: Number(o.acceptanceDeadline),
    totalUnits: o.totalUnits,
    totalDeposits: o.totalDeposits.toString(),
    clearingPrice: o.clearingPrice.toString(),
    merchantEntitlement: o.merchantEntitlement.toString(),
    totalWithdrawn: o.totalWithdrawn.toString(),
    accepted: o.accepted,
    cancelled: o.cancelled,
    merchantClaimed: o.merchantClaimed,
    status: Number(status),
  };
}
