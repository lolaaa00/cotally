"use client";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import type { PublicClient } from "viem";
import { DEPLOYMENT_BY_CHAIN, ENABLED_CHAIN_IDS, API_BASE_URL } from "@/lib/config";
import { useVerifiedDeployment } from "@/hooks/use-chain-reads";
import { apiFetch, type IndexerFreshness } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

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
