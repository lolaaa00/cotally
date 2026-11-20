"use client";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { cotallyOrdersAbi } from "@cotally/chain";
import type { Address, PublicClient } from "viem";
import { apiFetch, type IndexerFreshness } from "@/lib/api";
import { deploymentFor } from "@/lib/config";

/** QIE RPC rejects eth_getLogs ranges above 10,000 blocks (probed 2026-11-20). */
export const LOG_CHUNK = 9_000n;
export const MAX_CHUNKS = 25;

export type OrderEvent = { eventName: string; blockNumber: bigint; transactionHash: string; logIndex: number; actor?: string; amount?: bigint; units?: number };

async function scanLogs(client: PublicClient, contract: Address, from: bigint, args: { orderId?: bigint; buyer?: Address; merchant?: Address }) {
  const head = await client.getBlockNumber();
  const earliest = head > LOG_CHUNK * BigInt(MAX_CHUNKS) ? head - LOG_CHUNK * BigInt(MAX_CHUNKS) : 0n;
  const start = from > earliest ? from : earliest;
  const out: OrderEvent[] = [];
  for (let lo = start; lo <= head; lo += LOG_CHUNK + 1n) {
    const hi = lo + LOG_CHUNK > head ? head : lo + LOG_CHUNK;
    const logs = await client.getContractEvents({
      address: contract,
      abi: cotallyOrdersAbi,
      fromBlock: lo,
      toBlock: hi,
      ...(args.orderId ? { args: { orderId: args.orderId } } : {}),
    });
    for (const l of logs) {
      const a = l.args as Record<string, unknown>;
      if (args.buyer && String(a.buyer ?? "").toLowerCase() !== args.buyer.toLowerCase() && String(a.merchant ?? "").toLowerCase() !== (args.merchant ?? "").toLowerCase()) continue;
      out.push({
        eventName: l.eventName,
        blockNumber: l.blockNumber,
        transactionHash: l.transactionHash,
        logIndex: l.logIndex,
        actor: (a.buyer ?? a.merchant ?? a.payoutRecipient) as string | undefined,
        amount: (a.amount ?? a.merchantEntitlement) as bigint | undefined,
        units: (a.units ?? a.totalUnits) as number | undefined,
      });
    }
  }
  return { events: out, complete: start === from, scannedFrom: start, head };
}

export function useOrderEvents(chainId: number | undefined, orderId: bigint | undefined) {
  const dep = deploymentFor(chainId);
  const client = usePublicClient({ chainId: chainId as never });
  return useQuery({
    queryKey: ["order-events", chainId, orderId?.toString()],
    enabled: Boolean(dep?.ordersAddress && orderId && client),
    refetchInterval: 30_000,
    queryFn: async () => {
      try {
        const { data, meta } = await apiFetch<{ block_number: number; tx_hash: string; log_index: number; event_name: string; actor: string | null; amount: string | null; units: number | null }[]>(
          `/orders/${chainId}/${dep!.ordersAddress}/${orderId}/activity`,
        );
        const freshness = meta?.indexer as IndexerFreshness | undefined;
        if (freshness && !freshness.stale) {
          return {
            source: "indexer" as const,
            freshness,
            complete: true,
            events: data.map((r) => ({ eventName: r.event_name, blockNumber: BigInt(r.block_number), transactionHash: r.tx_hash, logIndex: r.log_index, actor: r.actor ?? undefined, amount: r.amount ? BigInt(r.amount) : undefined, units: r.units ?? undefined })),
          };
        }
      } catch {
        /* fall through to chain */
      }
      const r = await scanLogs(client as PublicClient, dep!.ordersAddress!, dep!.deploymentBlock, { orderId });
      return { source: "chain" as const, freshness: undefined, ...r };
    },
  });
}

/** Order IDs a wallet participated in (as buyer or merchant). API first, bounded chain scan fallback. */
export function useWalletOrders(chainId: number | undefined, wallet: Address | undefined) {
  const dep = deploymentFor(chainId);
  const client = usePublicClient({ chainId: chainId as never });
  return useQuery({
    queryKey: ["wallet-orders", chainId, wallet],
    enabled: Boolean(dep?.ordersAddress && wallet && client),
    queryFn: async () => {
      const c = client as PublicClient;
      const head = await c.getBlockNumber();
      const asBuyer = new Set<bigint>();
      const asMerchant = new Set<bigint>();
      let start: bigint | null = null;
      let source: "indexer+chain" | "chain" = "chain";
      try {
        const { data, meta } = await apiFetch<{ asBuyer: string[]; asMerchant: string[] }>(`/wallets/${wallet}/orders?chainId=${chainId}`);
        const freshness = meta?.indexer as IndexerFreshness | undefined;
        if (freshness && !freshness.stale && freshness.lastIndexedBlock != null) {
          data.asBuyer.forEach((id) => asBuyer.add(BigInt(id)));
          data.asMerchant.forEach((id) => asMerchant.add(BigInt(id)));
          // The index lags by up to one cron interval: scan the gap directly so recent activity is never missing.
          start = BigInt(freshness.lastIndexedBlock) + 1n;
          source = "indexer+chain";
        }
      } catch {
        /* fall back to chain only */
      }
      const earliest = head > LOG_CHUNK * BigInt(MAX_CHUNKS) ? head - LOG_CHUNK * BigInt(MAX_CHUNKS) : 0n;
      const chainFrom = dep!.deploymentBlock > earliest ? dep!.deploymentBlock : earliest;
      if (start === null || start < chainFrom) start = chainFrom;
      for (let lo = start; lo <= head; lo += LOG_CHUNK + 1n) {
        const hi = lo + LOG_CHUNK > head ? head : lo + LOG_CHUNK;
        const [joined, created] = await Promise.all([
          c.getContractEvents({ address: dep!.ordersAddress!, abi: cotallyOrdersAbi, eventName: "OrderJoined", args: { buyer: wallet }, fromBlock: lo, toBlock: hi }),
          c.getContractEvents({ address: dep!.ordersAddress!, abi: cotallyOrdersAbi, eventName: "OrderCreated", args: { merchant: wallet }, fromBlock: lo, toBlock: hi }),
        ]);
        joined.forEach((l) => asBuyer.add(l.args.orderId!));
        created.forEach((l) => asMerchant.add(l.args.orderId!));
      }
      return {
        source,
        complete: source === "indexer+chain" || chainFrom === dep!.deploymentBlock,
        asBuyer: [...asBuyer].sort((a, b) => Number(b - a)),
        asMerchant: [...asMerchant].sort((a, b) => Number(b - a)),
      };
    },
  });
}
