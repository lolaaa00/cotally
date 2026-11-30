"use client";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { PublicClient } from "viem";
import { DEPLOYMENT_BY_CHAIN, ENABLED_CHAIN_IDS, API_BASE_URL, tokenSymbol } from "@/lib/config";
import { useVerifiedDeployment } from "@/hooks/use-chain-reads";
import { apiFetch, type IndexerFreshness } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Amount } from "./amount";
import { cotallyOrdersAbi } from "@cotally/chain";
import { capacityRoom } from "@/lib/utils";

/** Live exposure of the whole contract: what it holds, what it owes, and room left under the global cap. */
function Capacity({ chainId, client }: { chainId: number; client: PublicClient | undefined }) {
  const dep = DEPLOYMENT_BY_CHAIN[chainId as keyof typeof DEPLOYMENT_BY_CHAIN]!;
  const q = useQuery({
    queryKey: ["capacity", chainId, dep.ordersAddress],
    enabled: Boolean(client && dep.ordersAddress),
    refetchInterval: 20_000,
    retry: 0,
    queryFn: async () => {
      const opts = { address: dep.ordersAddress!, abi: cotallyOrdersAbi } as const;
      const [solv, maxTotal, maxOrder] = await Promise.all([
        client!.readContract({ ...opts, functionName: "solvency" }),
        client!.readContract({ ...opts, functionName: "maxTotalLiabilities" }),
        client!.readContract({ ...opts, functionName: "maxOrderDeposit" }),
      ]);
      return { balance: solv[0], liabilities: solv[1], deficit: solv[2], maxTotal, maxOrder };
    },
  });
  if (!dep.ordersAddress) return null;
  const sym = tokenSymbol(chainId);
  if (q.isLoading) return <p>Capacity: checking…</p>;
  if (q.isError || !q.data) return <p>Capacity: <Badge variant="muted">unavailable</Badge></p>;
  const { room, usedPct } = capacityRoom(q.data.liabilities, q.data.maxTotal);
  // Amounts may be very long (local test caps are 10^18 tokens): let them wrap rather than widen the page.
  const wrap = "whitespace-normal [overflow-wrap:anywhere]";
  const row = "flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2";
  return (
    <div className="min-w-0" data-testid={`capacity-${chainId}`}>
      <p className="t-label">Capacity</p>
      <dl className="mt-1 divide-y divide-border border-y border-border">
        <div className={row}><dt className="text-muted-foreground">Owed across all orders</dt><dd><Amount value={q.data.liabilities} symbol={sym} className={wrap} /></dd></div>
        <div className={row}><dt className="text-muted-foreground">Global cap</dt><dd><Amount value={q.data.maxTotal} symbol={sym} className={wrap} /> <span className="text-muted-foreground">({usedPct}% used)</span></dd></div>
        <div className={row}><dt className="text-muted-foreground">Room for new deposits</dt><dd><Amount value={room} symbol={sym} className={wrap} /></dd></div>
        <div className={row}>
          <dt className="text-muted-foreground">Held by the contract</dt>
          <dd className="flex flex-wrap items-center justify-end gap-x-2">
            <Amount value={q.data.balance} symbol={sym} className={wrap} />
            {q.data.deficit > 0n ? <Badge variant="danger">short; new deposits refused</Badge> : <Badge variant="success">fully backed</Badge>}
          </dd>
        </div>
        {q.data.deficit > 0n ? <div className={row}><dt className="text-danger">Shortfall</dt><dd className="text-danger"><Amount value={q.data.deficit} symbol={sym} className={wrap} /></dd></div> : null}
      </dl>
      <p className="mt-2 text-[0.875rem] text-muted-foreground">
        Each order&apos;s potential deposits are capped at <Amount value={q.data.maxOrder} symbol={sym} className={wrap} />. Unclaimed rebates and refunds count toward the cap until they are claimed.
      </p>
    </div>
  );
}

function ChainStatus({ chainId }: { chainId: number }) {
  const dep = DEPLOYMENT_BY_CHAIN[chainId as keyof typeof DEPLOYMENT_BY_CHAIN]!;
  const client = usePublicClient({ chainId: chainId as never }) as PublicClient | undefined;
  const rpc = useQuery({
    queryKey: ["rpc-status", chainId],
    enabled: Boolean(client),
    refetchInterval: 20_000,
    retry: 0,
    queryFn: async () => {
      const t = performance.now();
      const [id, block] = await Promise.all([client!.getChainId(), client!.getBlock()]);
      return { id, number: block.number, timestamp: block.timestamp, ms: Math.round(performance.now() - t) };
    },
  });
  const verified = useVerifiedDeployment(chainId);
  return (
    <Card data-testid={`chain-status-${chainId}`}>
      <CardHeader><p className="t-label">Chain {chainId}</p><CardTitle>{dep.label}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-[0.95rem] [&_p]:leading-relaxed">
        <p>RPC {dep.rpcUrl}: {rpc.isLoading ? "checking…" : rpc.isError ? <Badge variant="danger">unreachable</Badge> : rpc.data!.id === chainId ? <Badge variant="success">ok · block {rpc.data!.number.toString()} · {rpc.data!.ms} ms</Badge> : <Badge variant="danger">wrong chain {rpc.data!.id}</Badge>}</p>
        <p>Contract: {verified.isLoading ? "checking…" : verified.data?.state === "verified" ? <Badge variant="success">bytecode present · token {verified.data.symbol} · 6 decimals</Badge> : <><Badge variant={verified.data?.state === "failed" ? "danger" : "muted"}>{verified.data?.state === "failed" ? "verification failed" : "not active"}</Badge><span className="mt-1.5 block text-[0.875rem] text-muted-foreground">{verified.data && "reason" in verified.data ? verified.data.reason : "unknown"}</span></>}</p>
        <Capacity chainId={chainId} client={client} />
      </CardContent>
    </Card>
  );
}

export function StatusView() {
  const api = useQuery({
    queryKey: ["api-health"],
    refetchInterval: 30_000,
    retry: 0,
    queryFn: async () => {
      const [h, i] = await Promise.all([apiFetch<{ environment: string; chainId: number; database: string; rpc: { ok: boolean } }>("/health"), apiFetch<IndexerFreshness>("/indexer/status")]);
      return { health: h.data, indexer: i.data };
    },
  });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">{ENABLED_CHAIN_IDS.map((id) => <ChainStatus key={id} chainId={id} />)}</div>
      <Card data-testid="api-status">
        <CardHeader><p className="t-label">Off-chain services</p><CardTitle>COTALLY API &amp; indexer</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-[0.95rem] [&_p]:leading-relaxed">
          {!API_BASE_URL ? <p>No API configured in this build. Discovery and receipts use direct chain reads.</p> : api.isLoading ? <p>Checking…</p> : api.isError ? (
            <p><Badge variant="danger">INDEXER_UNAVAILABLE</Badge> The API is unreachable. All financial reads and claims still work directly against the contract.</p>
          ) : (
            <>
              <p>API: <Badge variant="success">{api.data!.health.environment}</Badge> chain {api.data!.health.chainId} · database {api.data!.health.database} · RPC {api.data!.health.rpc.ok ? "ok" : "degraded"}</p>
              <p>Indexer: <Badge variant={api.data!.indexer.stale ? "warning" : "success"}>{api.data!.indexer.state}{api.data!.indexer.stale ? " · STALE" : ""}</Badge> last block {api.data!.indexer.lastIndexedBlock ?? "n/a"} · {api.data!.indexer.ageSeconds ?? "n/a"}s ago · lag {api.data!.indexer.lagBlocks ?? "n/a"} blocks</p>
              {api.data!.indexer.lastError ? <p className="text-xs text-muted-foreground">Last error: {api.data!.indexer.lastError}</p> : null}
            </>
          )}
          <Button size="sm" variant="outline" onClick={() => api.refetch()}>Refresh</Button>
        </CardContent>
      </Card>
    </div>
  );
}
