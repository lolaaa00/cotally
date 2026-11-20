import { decodeEventLog, type Address, type Hex, type Log, type TransactionReceipt } from "viem";
import { cotallyOrdersAbi } from "./abi/CotallyOrders.js";

export const ORDER_EVENT_NAMES = [
  "OrderCreated",
  "OrderJoined",
  "OrderAccepted",
  "MerchantProceedsClaimed",
  "RebateClaimed",
  "RefundClaimed",
  "OrderCancelled",
] as const;
export type OrderEventName = (typeof ORDER_EVENT_NAMES)[number];

export type DecodedOrderEvent = {
  eventName: OrderEventName;
  args: Record<string, unknown>;
  blockNumber: bigint;
  blockHash: Hex;
  transactionHash: Hex;
  logIndex: number;
  address: Address;
};

/** Decode CotallyOrders logs emitted by `contract` only. Logs from any other address are ignored. */
export function decodeOrderLogs(logs: readonly Log[], contract: Address): DecodedOrderEvent[] {
  const out: DecodedOrderEvent[] = [];
  for (const log of logs) {
    if (log.address.toLowerCase() !== contract.toLowerCase()) continue;
    if (log.blockNumber == null || log.transactionHash == null || log.logIndex == null || log.blockHash == null) continue;
    try {
      const d = decodeEventLog({ abi: cotallyOrdersAbi, data: log.data, topics: log.topics });
      if (!(ORDER_EVENT_NAMES as readonly string[]).includes(d.eventName)) continue;
      out.push({
        eventName: d.eventName as OrderEventName,
        args: d.args as unknown as Record<string, unknown>,
        blockNumber: log.blockNumber,
        blockHash: log.blockHash,
        transactionHash: log.transactionHash,
        logIndex: log.logIndex,
        address: log.address,
      });
    } catch {
      // not one of our events
    }
  }
  return out;
}

/**
 * Extract the order ID created by a transaction. Requires a SUCCESSFUL receipt and an OrderCreated
 * event from the expected contract. Never derive IDs from local counters.
 */
export function orderIdFromReceipt(receipt: TransactionReceipt, contract: Address): { orderId: bigint; merchant: Address; offerHash: Hex } {
  if (receipt.status !== "success") throw new Error("Transaction reverted; no order was created");
  const ev = decodeOrderLogs(receipt.logs, contract).find((e) => e.eventName === "OrderCreated");
  if (!ev) throw new Error("No OrderCreated event from the COTALLY contract in this receipt");
  return { orderId: ev.args.orderId as bigint, merchant: ev.args.merchant as Address, offerHash: ev.args.offerHash as Hex };
}

/** Serialise bigint-bearing event args to JSON-safe strings for storage. */
export function jsonSafe(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, jsonSafe(v)]));
  return value;
}
