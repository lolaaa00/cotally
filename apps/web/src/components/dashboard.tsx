"use client";
import Link from "next/link";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { mockQusdcAbi } from "@cotally/chain";
import type { Address, PublicClient } from "viem";
import { readOrderView, useBuyer, useBuyers, useVerifiedDeployment } from "@/hooks/use-chain-reads";
import { useWalletOrders } from "@/hooks/use-events";
import { useTxFlow } from "@/hooks/use-tx-flow";
import { useNetworkStore } from "@/lib/store";
import { deploymentFor, tokenSymbol } from "@/lib/config";
import { orderHref, receiptHref } from "@/lib/order-id";
import { isUncharged, relativeTime } from "@/lib/utils";
import { OrderTitle } from "./order-title";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Alert } from "./ui/alert";
import { Skeleton } from "./ui/skeleton";
import { Button } from "./ui/button";
import { Amount } from "./amount";
import { StatusBadge } from "./status-badge";
import { WalletButton, NetworkGuard } from "./wallet";
import { TxStatus } from "./tx-status";

function useOrderViews(chainId: number, ids: bigint[]) {
  const dep = deploymentFor(chainId);
  const client = usePublicClient({ chainId: chainId as never }) as PublicClient | undefined;
  return useQuery({
    queryKey: ["order-views", chainId, ids.map(String).join(",")],
    enabled: Boolean(client && dep?.ordersAddress && ids.length),
    refetchInterval: 20_000,
    queryFn: () => Promise.all(ids.slice(0, 50).map((id) => readOrderView(client!, chainId, dep!.ordersAddress!, id))),
  });
}

function BuyerRow({ chainId, orderId, account }: { chainId: number; orderId: bigint; account: Address }) {
  const views = useOrderViews(chainId, [orderId]);
  const buyer = useBuyer(chainId, orderId, account);
  const o = views.data?.[0];
  const b = buyer.data;
  const sym = tokenSymbol(chainId);
  if (!o || !b) return <Skeleton className="h-16" />;
  const claimable = b.claimableRebate + b.claimableRefund;
  return (
    <li className="grid gap-2 border-t border-border py-4 text-[0.95rem] first:border-0 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-center" data-testid={`buyer-row-${orderId}`}>
      <div className="space-y-1">
        <Link className="font-medium hover:underline" href={orderHref(chainId, orderId)}><OrderTitle orderId={orderId} offerHash={o.offerHash} /></Link>
        <div><StatusBadge status={o.status} /></div>
      </div>
      <div><span className="text-xs text-muted-foreground">Units </span><span className="tabular">{b.units}</span></div>
      <div><span className="text-xs text-muted-foreground">Deposited </span><Amount value={b.deposited} symbol={sym} /></div>
      <div>
        {isUncharged(o.status) ? (
          <span className="text-xs text-muted-foreground">Not charged: full refund</span>
        ) : (
          <>
            <span className="text-xs text-muted-foreground">{o.accepted ? "Final price " : "Provisional "}</span>
            <Amount value={o.currentPrice} />
          </>
        )}
      </div>
      <div className="flex flex-col items-start gap-1 sm:items-end">
        {claimable > 0n ? (
          <Link href={orderHref(chainId, orderId)} className="inline-flex h-9 items-center gap-1 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-px">Claim <Amount value={claimable} symbol={sym} /></Link>
        ) : b.rebateClaimed || b.refundClaimed ? (
          <span className="text-xs text-success">{b.refundClaimed ? "Refund claimed" : "Rebate claimed"}</span>
        ) : (
          <span className="text-xs text-muted-foreground">Nothing claimable now</span>
        )}
        <Link href={receiptHref(chainId, orderId)} className="text-xs text-muted-foreground hover:underline">Receipt</Link>
      </div>
    </li>
  );
}

/** What the buyer can claim right now across every order they joined (live contract reads, shared cache). */
function ClaimSummary({ chainId, ids, account }: { chainId: number; ids: bigint[]; account: Address }) {
  const s = useBuyers(chainId, ids, account);
  const sym = tokenSymbol(chainId);
  if (!s.loaded || s.total === 0n) return null;
  return (
    <div role="status" className="rounded-[18px] border border-success/30 bg-success-bg px-5 py-4 text-success" data-testid="claim-summary">
      <p className="font-display text-[1.6rem] leading-tight">You have <Amount value={s.total} symbol={sym} /> to claim</p>
      <p className="mt-1 text-[0.9rem]">Across {s.ordersWithClaims === 1 ? "1 order" : `${s.ordersWithClaims} orders`}. Open the order marked Claim below; each claim is one wallet transaction and needs a little QIE for gas.</p>
    </div>
  );
}

function MerchantRows({ chainId, ids }: { chainId: number; ids: bigint[] }) {
  const views = useOrderViews(chainId, ids);
  const sym = tokenSymbol(chainId);
  if (views.isLoading) return <Skeleton className="h-24" />;
  return (
    <ul>
      {views.data?.map((o) => (
        <li key={o.orderId.toString()} className="grid gap-2 border-t border-border py-4 text-[0.95rem] first:border-0 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-center" data-testid={`merchant-row-${o.orderId}`}>
          <div className="space-y-1">
            <Link href={orderHref(chainId, o.orderId)} className="font-medium hover:underline"><OrderTitle orderId={o.orderId} offerHash={o.offerHash} /></Link>
            <div><StatusBadge status={o.status} /></div>
          </div>
          <div className="tabular">{o.totalUnits} / {o.maxUnits} units <span className="text-xs text-muted-foreground">(min {o.minUnits})</span></div>
          <div>
            {o.status === "AWAITING_ACCEPTANCE" ? <span className="text-xs text-warning">Accept {relativeTime(o.acceptanceDeadline)}</span> : null}
            {o.status === "OPEN" ? <span className="text-xs text-muted-foreground">Funding closes {relativeTime(o.fundingDeadline)}</span> : null}
            {o.accepted ? <span className="text-xs">{o.merchantClaimed ? "Withdrawn " : "Claimable "}<Amount value={o.merchantEntitlement} symbol={sym} /></span> : null}
            {o.status === "FAILED_MINIMUM" || o.status === "FAILED_ACCEPTANCE" ? <span className="text-xs text-muted-foreground">Failed: buyers claim full refunds; no proceeds</span> : null}
          </div>
          <Link href={orderHref(chainId, o.orderId)} className="inline-flex h-9 items-center rounded-full border border-foreground/20 px-4 text-sm font-medium transition-colors hover:border-foreground/50">Manage</Link>
        </li>
      ))}
    </ul>
  );
}

function TestFaucet({ chainId }: { chainId: number }) {
  const dep = deploymentFor(chainId);
  const verified = useVerifiedDeployment(chainId);
  const qc = useQueryClient();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxFlow({ key: `faucet:${chainId}`, chainId, onConfirmed: () => qc.invalidateQueries({ queryKey: ["buyer"] }) });
  if (!dep || dep.isProductionValue || verified.data?.state !== "verified") return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Test tokens</CardTitle>
        <CardDescription>MockQUSDC is a valueless test token on {dep.label}. It is not QUSDC.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <NetworkGuard chainId={chainId}>
          <Button variant="outline" onClick={() => tx.run(() => writeContractAsync({ chainId: chainId as never, address: dep.tokenAddress!, abi: mockQusdcAbi, functionName: "faucet", args: [1_000n * 1_000_000n] }))} data-testid="faucet">
            Mint 1,000 test mQUSDC
          </Button>
        </NetworkGuard>
        <TxStatus state={tx.state} chainId={chainId} successText="Test tokens minted to your wallet." onReset={tx.reset} />
      </CardContent>
    </Card>
  );
}

export function Dashboard() {
  const { address } = useAccount();
  const chainId = useNetworkStore((s) => s.viewChainId);
  const dep = deploymentFor(chainId);
  const orders = useWalletOrders(chainId, address);
  if (!address) {
    return (
      <div className="rounded-[22px] border border-dashed border-foreground/20 px-6 py-16 text-center">
        <p className="font-display text-[2.25rem] leading-tight">Connect a wallet to see your orders</p>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">Your positions are read directly from the contract; no account or sign-in is needed.</p>
        <div className="mt-6 flex justify-center"><WalletButton /></div>
      </div>
    );
  }
  if (!dep?.ordersAddress) return <Alert variant="info" title={`COTALLY is not deployed on ${dep?.label ?? "this network"}`}>{dep?.disabledReason}</Alert>;
  return (
    <div className="space-y-6">
      {orders.data && !orders.data.complete ? <Alert variant="warning">The search index is unavailable, so only recent blocks were checked. Older orders may be missing; you can still open them by link.</Alert> : null}
      <p className="t-meta" data-testid="dashboard-source">Your orders were found {orders.data?.source === "indexer+chain" ? "through the search index plus the latest blocks" : "by scanning recent blocks on the chain"}. Balances and claimable amounts are always live contract reads.</p>
      {orders.data && orders.data.asBuyer.length > 0 ? <ClaimSummary chainId={chainId} ids={orders.data.asBuyer} account={address} /> : null}
      <Card>
        <CardHeader><CardTitle>Orders you joined</CardTitle></CardHeader>
        <CardContent>
          {orders.isLoading ? <Skeleton className="h-24" /> : orders.isError ? <Alert variant="danger">Could not load your orders from the API or the chain.</Alert> : orders.data!.asBuyer.length === 0 ? <p className="text-sm text-muted-foreground">You have not joined any orders on {dep.label}.</p> : (
            <ul>{orders.data!.asBuyer.map((id) => <BuyerRow key={id.toString()} chainId={chainId} orderId={id} account={address} />)}</ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Offers you created</CardTitle></CardHeader>
        <CardContent>
          {orders.isLoading ? <Skeleton className="h-24" /> : orders.data && orders.data.asMerchant.length > 0 ? <MerchantRows chainId={chainId} ids={orders.data.asMerchant} /> : <p className="text-sm text-muted-foreground">No offers created from this wallet on {dep.label}. <Link href="/create" className="underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">Create one</Link>.</p>}
        </CardContent>
      </Card>
      <TestFaucet chainId={chainId} />
    </div>
  );
}
