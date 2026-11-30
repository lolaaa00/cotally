"use client";
import { useQuery } from "@tanstack/react-query";
import { formatTokenAmount } from "@cotally/shared";
import { apiFetch } from "@/lib/api";
import { useNetworkStore } from "@/lib/store";
import { deploymentFor, tokenSymbol } from "@/lib/config";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Alert } from "./ui/alert";

const LABELS: [string, string, boolean][] = [
  ["orders_created", "Orders created", false],
  ["orders_funded", "Orders with at least one deposit", false],
  ["orders_accepted", "Orders financially accepted", false],
  ["orders_with_refunds", "Orders with refunds claimed", false],
  ["orders_cancelled", "Orders cancelled", false],
  ["units_funded", "Units funded", false],
  ["deposit_volume", "Deposit volume", true],
  ["merchant_proceeds_withdrawn", "Merchant proceeds withdrawn", true],
  ["rebates_withdrawn", "Buyer rebates withdrawn", true],
  ["refunds_withdrawn", "Refunds withdrawn", true],
  ["distinct_contributing_addresses", "Distinct contributing wallet addresses", false],
];

export function MetricsView() {
  const chainId = useNetworkStore((s) => s.viewChainId);
  const dep = deploymentFor(chainId);
  const q = useQuery({ queryKey: ["metrics", chainId], retry: 0, queryFn: () => apiFetch<Record<string, string>>(`/metrics/public?chainId=${chainId}`) });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Verifiable on-chain metrics — {dep?.label}</CardTitle>
        <CardDescription>
          Counts of indexed contract events. Wallet addresses are not people; accepted orders do not prove delivery.{dep && !dep.isProductionValue ? " Testnet activity is not production traction." : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {q.isError ? <Alert variant="info">Metrics require the COTALLY indexer, which is not reachable for this network.</Alert> : q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : Object.keys(q.data!.data).length === 0 ? <p className="text-sm text-muted-foreground">No indexed activity yet. COTALLY reports zero honestly rather than estimating.</p> : (
          <dl className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {LABELS.map(([k, label, money]) => (
              <div key={k} className="border-t border-border pt-4">
                <dt className="t-label">{label}</dt>
                <dd className="mt-2 font-display text-[2.25rem] leading-none tabular">{money ? `${formatTokenAmount(BigInt(q.data!.data[k] ?? "0"))} ${tokenSymbol(chainId)}` : (q.data!.data[k] ?? "0")}</dd>
              </div>
            ))}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
