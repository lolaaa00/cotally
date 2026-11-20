"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { ArrowRight, Database, Link2 } from "lucide-react";
import { cotallyOrdersAbi } from "@cotally/chain";
import { formatTokenAmount, priceAtUnits, STATUS_KEYS, type StatusKey } from "@cotally/shared";
import type { PublicClient } from "viem";
import { apiFetch, type ApiOffer, type IndexerFreshness } from "@/lib/api";
import { deploymentFor, tokenSymbol } from "@/lib/config";
import { useNetworkStore } from "@/lib/store";
import { readOrderView } from "@/hooks/use-chain-reads";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Skeleton } from "./ui/skeleton";
import { Alert } from "./ui/alert";
import { StatusBadge } from "./status-badge";
import { relativeTime } from "@/lib/utils";

type Row = {
  orderId: string;
  title: string | null;
  integrity: string;
  status: StatusKey | null;
  totalUnits: number | null;
  minUnits: number;
  maxUnits: number;
  baseUnitPrice: bigint;
  bestPrice: bigint;
  fundingDeadline: number;
};

type Result = { rows: Row[]; source: "indexer" | "chain"; freshness?: IndexerFreshness; apiError?: string };

async function fromChain(client: PublicClient, chainId: number, contract: `0x${string}`, limit: number): Promise<Row[]> {
  const count = await client.readContract({ address: contract, abi: cotallyOrdersAbi, functionName: "orderCount" });
  const ids: bigint[] = [];
  for (let i = count; i > 0n && ids.length < limit; i--) ids.push(i);
  const views = await Promise.all(ids.map((id) => readOrderView(client, chainId, contract, id)));
  return views.map((v) => ({
    orderId: v.orderId.toString(),
    title: null,
    integrity: "NOT_CHECKED",
    status: v.status,
    totalUnits: v.totalUnits,
    minUnits: v.minUnits,
    maxUnits: v.maxUnits,
    baseUnitPrice: v.baseUnitPrice,
    bestPrice: v.tiers.at(-1)?.pricePerUnit ?? v.baseUnitPrice,
    fundingDeadline: Number(v.fundingDeadline),
  }));
}

export function OfferList({ limit = 12, compact = false }: { limit?: number; compact?: boolean }) {
  const viewChainId = useNetworkStore((s) => s.viewChainId);
  const dep = deploymentFor(viewChainId);
  const client = usePublicClient({ chainId: viewChainId as never });
  const q = useQuery<Result>({
    queryKey: ["offers", viewChainId, dep?.ordersAddress, limit],
    enabled: Boolean(dep),
    refetchInterval: 30_000,
    queryFn: async () => {
      if (!dep?.ordersAddress) return { rows: [], source: "chain" };
      let apiError: string | undefined;
      try {
        const { data, meta } = await apiFetch<ApiOffer[]>(`/offers?chainId=${viewChainId}&limit=${limit}`);
        const freshness = meta?.indexer as IndexerFreshness | undefined;
        if (freshness && !freshness.stale) {
          return {
            source: "indexer",
            freshness,
            rows: data.map((o) => ({
              orderId: o.orderId,
              title: o.title,
              integrity: o.integrity,
              status: (o.snapshot?.status as StatusKey | undefined) ?? null,
              totalUnits: o.snapshot?.totalUnits ?? null,
              minUnits: o.minUnits,
              maxUnits: o.maxUnits,
              baseUnitPrice: BigInt(o.baseUnitPrice),
              bestPrice: BigInt(o.baseUnitPrice),
              fundingDeadline: o.fundingDeadline,
            })),
          };
        }
        apiError = "Indexer data is stale; showing direct contract reads.";
      } catch (e) {
        apiError = e instanceof Error ? e.message : "API unavailable";
      }
      const rows = await fromChain(client as PublicClient, viewChainId, dep.ordersAddress, limit);
      return { rows, source: "chain", apiError };
    },
  });

  if (!dep?.ordersAddress) {
    return (
      <Alert variant="info" title={`No COTALLY contract on ${dep?.label ?? "this network"}`}>
        {dep?.disabledReason ?? "Switch network to browse offers."}
      </Alert>
    );
  }
  if (q.isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy>
        {Array.from({ length: compact ? 3 : 6 }).map((_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    );
  }
  if (q.isError) return <Alert variant="danger" title="Could not load offers">Neither the COTALLY API nor the QIE RPC responded. Try again shortly, or check the status page.</Alert>;
  const { rows, source, freshness, apiError } = q.data!;
  const sym = tokenSymbol(viewChainId);
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" data-testid="offer-source">
        {source === "indexer" ? <Database className="size-3.5" aria-hidden /> : <Link2 className="size-3.5" aria-hidden />}
        {source === "indexer"
          ? `Indexed data up to block ${freshness?.lastIndexedBlock ?? "?"} (${freshness?.ageSeconds ?? "?"}s old). Open an offer to read live contract state.`
          : "Read directly from the QIE contract (live)."}
        {apiError ? <span>· {apiError}</span> : null}
      </p>
      {rows.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="font-medium">No offers on {dep.label} yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">COTALLY shows only real on-chain offers — there are no sample listings.</p>
          <Link href="/create" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
            Create the first offer <ArrowRight className="size-4" />
          </Link>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => {
            const pct = r.totalUnits != null ? Math.min(100, Math.round((r.totalUnits / r.maxUnits) * 100)) : null;
            return (
              <li key={r.orderId}>
                <Link href={`/order?id=${viewChainId}:${r.orderId}`} className="block h-full rounded-xl focus-visible:outline-2" data-testid={`offer-card-${r.orderId}`}>
                  <Card className="flex h-full flex-col gap-3 p-4 transition-colors hover:border-primary/40">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 font-medium">{r.title ?? `Order #${r.orderId}`}</p>
                      <span className="shrink-0 text-xs text-muted-foreground">#{r.orderId}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {r.status ? <StatusBadge status={r.status} /> : <Badge variant="muted">Status: open to check</Badge>}
                      {r.integrity === "VERIFIED" ? <Badge variant="outline">Description hash verified</Badge> : r.integrity === "NOT_CHECKED" ? null : <Badge variant="warning">Description unavailable</Badge>}
                    </div>
                    <p className="text-sm">
                      Deposit <strong className="tabular">{formatTokenAmount(r.baseUnitPrice)} {sym}</strong> / unit
                      {r.bestPrice < r.baseUnitPrice ? <span className="text-muted-foreground"> · as low as {formatTokenAmount(r.bestPrice)} with enough buyers</span> : null}
                    </p>
                    {pct != null ? (
                      <div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={r.totalUnits!} aria-valuemin={0} aria-valuemax={r.maxUnits} aria-label="Units funded">
                          <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground tabular">
                          {r.totalUnits} / {r.maxUnits} units · minimum {r.minUnits}
                        </p>
                      </div>
                    ) : null}
                    <p className="mt-auto text-xs text-muted-foreground">Funding closes {relativeTime(r.fundingDeadline)}</p>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export { priceAtUnits, STATUS_KEYS };
