import { encodeAbiParameters, encodeEventTopics, encodeFunctionResult, decodeFunctionData, keccak256, toHex, type Hex } from "viem";
import { cotallyOrdersAbi } from "@cotally/chain";
import { RpcError, type Rpc, type RpcLog, type RpcReceipt, type RpcBlock } from "../src/rpc.js";

export const CONTRACT = "0x5fbdb2315678afecb367f032d93f642f64180aa3";
export const MERCHANT = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";
export const PAYOUT = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc";
export const BUYER = "0x90f79bf6eb2c4f870365e785982e1f101e93b906";

type EventName = "OrderCreated" | "OrderJoined" | "OrderAccepted" | "MerchantProceedsClaimed" | "RebateClaimed" | "RefundClaimed" | "OrderCancelled";

const DATA_TYPES: Record<EventName, { names: string[]; types: Parameters<typeof encodeAbiParameters>[0] }> = {
  OrderCreated: {
    names: ["offerHash", "baseUnitPrice", "minUnits", "maxUnits", "fundingDeadline", "acceptanceDeadline", "tiers"],
    types: [
      { type: "bytes32" }, { type: "uint128" }, { type: "uint32" }, { type: "uint32" }, { type: "uint64" }, { type: "uint64" },
      { type: "tuple[]", components: [{ type: "uint32", name: "thresholdUnits" }, { type: "uint128", name: "pricePerUnit" }] },
    ],
  },
  OrderJoined: { names: ["units", "amount", "buyerTotalUnits", "orderTotalUnits"], types: [{ type: "uint32" }, { type: "uint256" }, { type: "uint32" }, { type: "uint32" }] },
  OrderAccepted: { names: ["totalUnits", "clearingPrice", "merchantEntitlement", "totalRebates"], types: [{ type: "uint32" }, { type: "uint128" }, { type: "uint256" }, { type: "uint256" }] },
  MerchantProceedsClaimed: { names: ["amount"], types: [{ type: "uint256" }] },
  RebateClaimed: { names: ["amount"], types: [{ type: "uint256" }] },
  RefundClaimed: { names: ["amount"], types: [{ type: "uint256" }] },
  OrderCancelled: { names: [], types: [] },
};

export type ChainOrder = {
  merchant: string; payoutRecipient: string; offerHash: Hex; baseUnitPrice: bigint; minUnits: number; maxUnits: number;
  fundingDeadline: bigint; acceptanceDeadline: bigint; totalUnits: number; totalDeposits: bigint; clearingPrice: bigint;
  merchantEntitlement: bigint; totalWithdrawn: bigint; accepted: boolean; cancelled: boolean; merchantClaimed: boolean; status: number;
};

/** Deterministic in-memory QIE-like chain for indexer tests. */
export class FakeChain implements Rpc {
  head = 200n;
  blockSalt = new Map<bigint, string>(); // change a salt to simulate a reorg
  logs: RpcLog[] = [];
  receipts = new Map<string, RpcReceipt>();
  orders = new Map<bigint, ChainOrder>();
  failNext: { method: string; error: RpcError }[] = [];
  maxLogRange = 10_000n;
  chain = 1983;
  calls: string[] = [];
  private txCounter = 0;

  get subrequests() {
    return this.calls.length;
  }

  hashOf(n: bigint): string {
    return keccak256(toHex(`block-${n}-${this.blockSalt.get(n) ?? ""}`));
  }

  private maybeFail(method: string) {
    this.calls.push(method);
    const i = this.failNext.findIndex((f) => f.method === method);
    if (i >= 0) throw this.failNext.splice(i, 1)[0]!.error;
  }

  async chainId() { this.maybeFail("eth_chainId"); return this.chain; }
  async blockNumber() { this.maybeFail("eth_blockNumber"); return this.head; }
  async getBlock(n: bigint): Promise<RpcBlock | null> {
    this.maybeFail("eth_getBlockByNumber");
    if (n > this.head) return null;
    return { number: toHex(n), hash: this.hashOf(n), parentHash: this.hashOf(n - 1n), timestamp: toHex(1_800_000_000n + n) };
  }
  async getLogs(address: string, from: bigint, to: bigint) {
    this.maybeFail("eth_getLogs");
    if (to - from + 1n > this.maxLogRange) throw new RpcError("eth_getLogs: query returned more than 10000 results", false, -32000);
    return this.logs
      .filter((l) => l.address === address && BigInt(l.blockNumber) >= from && BigInt(l.blockNumber) <= to)
      .map((l) => ({ ...l, blockHash: this.hashOf(BigInt(l.blockNumber)) }));
  }
  async getReceipt(hash: string) {
    this.maybeFail("eth_getTransactionReceipt");
    const r = this.receipts.get(hash);
    return r ? { ...r, blockHash: this.hashOf(BigInt(r.blockNumber)) } : null;
  }
  async call(to: string, data: string) {
    this.maybeFail("eth_call");
    if (to !== CONTRACT) throw new RpcError("eth_call: execution reverted", false, 3);
    const d = decodeFunctionData({ abi: cotallyOrdersAbi, data: data as Hex });
    const id = d.args![0] as bigint;
    const o = this.orders.get(id);
    if (!o) throw new RpcError("eth_call: execution reverted: OrderNotFound", false, 3);
    if (d.functionName === "getOrderStatus") return encodeFunctionResult({ abi: cotallyOrdersAbi, functionName: "getOrderStatus", result: o.status });
    return encodeFunctionResult({
      abi: cotallyOrdersAbi,
      functionName: "getOrder",
      result: {
        merchant: o.merchant as Hex, fundingDeadline: o.fundingDeadline, minUnits: o.minUnits, payoutRecipient: o.payoutRecipient as Hex,
        acceptanceDeadline: o.acceptanceDeadline, maxUnits: o.maxUnits, offerHash: o.offerHash, baseUnitPrice: o.baseUnitPrice,
        clearingPrice: o.clearingPrice, totalUnits: o.totalUnits, tierCount: 1, accepted: o.accepted, cancelled: o.cancelled,
        merchantClaimed: o.merchantClaimed, createdAt: 0n, totalDeposits: o.totalDeposits, merchantEntitlement: o.merchantEntitlement,
        totalWithdrawn: o.totalWithdrawn,
      },
    });
  }

  /** Append a mined transaction containing one event; returns its tx hash. */
  emit(block: bigint, eventName: EventName, indexed: Record<string, unknown>, data: Record<string, unknown>, opts: { status?: "0x1" | "0x0"; address?: string } = {}): Hex {
    const tx = keccak256(toHex(`tx-${++this.txCounter}`));
    const topics = encodeEventTopics({ abi: cotallyOrdersAbi, eventName, args: indexed as never }) as string[];
    const spec = DATA_TYPES[eventName];
    const encoded = encodeAbiParameters(spec.types, spec.names.map((n) => data[n]) as never);
    const log: RpcLog = {
      address: opts.address ?? CONTRACT, topics, data: encoded, blockNumber: toHex(block), blockHash: this.hashOf(block),
      transactionHash: tx, logIndex: toHex(this.logs.filter((l) => l.blockNumber === toHex(block)).length),
    };
    this.logs.push(log);
    this.receipts.set(tx, { status: opts.status ?? "0x1", blockHash: this.hashOf(block), blockNumber: toHex(block), transactionHash: tx, logs: [log] });
    return tx;
  }

  createOrder(block: bigint, id: bigint, offerHash: Hex): Hex {
    this.orders.set(id, {
      merchant: MERCHANT, payoutRecipient: PAYOUT, offerHash, baseUnitPrice: 100_000_000n, minUnits: 2, maxUnits: 10, fundingDeadline: 1_900_000_000n,
      acceptanceDeadline: 1_900_003_600n, totalUnits: 0, totalDeposits: 0n, clearingPrice: 0n, merchantEntitlement: 0n, totalWithdrawn: 0n,
      accepted: false, cancelled: false, merchantClaimed: false, status: 0,
    });
    return this.emit(block, "OrderCreated", { orderId: id, merchant: MERCHANT, payoutRecipient: PAYOUT }, {
      offerHash, baseUnitPrice: 100_000_000n, minUnits: 2, maxUnits: 10, fundingDeadline: 1_900_000_000n, acceptanceDeadline: 1_900_003_600n,
      tiers: [{ thresholdUnits: 5, pricePerUnit: 90_000_000n }],
    });
  }

  join(block: bigint, id: bigint, buyer: string, units: number, opts: { mutateChain?: boolean } = {}): Hex {
    const o = this.orders.get(id)!;
    if (opts.mutateChain !== false) {
      o.totalUnits += units;
      o.totalDeposits += BigInt(units) * o.baseUnitPrice;
    }
    return this.emit(block, "OrderJoined", { orderId: id, buyer }, { units, amount: BigInt(units) * o.baseUnitPrice, buyerTotalUnits: units, orderTotalUnits: o.totalUnits });
  }
}
