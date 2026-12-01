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
import { formatDateTime, fundingLine, isUncharged, relativeTime } from "@/lib/utils";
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

/** Funded units against the maximum, with the minimum marked: the same visual language as the marketplace cards. */
function FundingBar({ funded, min, max }: { funded: number; min: number; max: number }) {
  const pct = Math.min(100, Math.round((funded / Math.max(1, max)) * 100));
  return (
    <div className="space-y-1.5">
      <div className="relative h-[3px] bg-border" role="progressbar" aria-valuenow={funded} aria-valuemin={0} aria-valuemax={max} aria-label="Units funded">
        <div className="absolute inset-y-0 left-0 bg-foreground" style={{ width: `${pct}%` }} />
        <span aria-hidden className="absolute -top-[5px] h-[13px] w-px bg-foreground/50" style={{ left: `${Math.min(100, (min / Math.max(1, max)) * 100)}%` }} />
      </div>
      <p className="t-meta tabular"><strong>{funded}</strong> / {max} units · minimum {min}</p>
    </div>
  );
}

const actionPrimary = "inline-flex h-10 items-center justify-center gap-1 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-px";
const actionOutline = "inline-flex h-10 items-center justify-center rounded-full border border-foreground/20 px-5 text-sm font-semibold transition-colors hover:border-foreground/50";

function BuyerRow({ chainId, orderId, account }: { chainId: number; orderId: bigint; account: Address }) {
  const views = useOrderViews(chainId, [orderId]);
  const buyer = useBuyer(chainId, orderId, account);
  const o = views.data?.[0];
  const b = buyer.data;
  const sym = tokenSymbol(chainId);
  if (!o || !b) return <li><Skeleton className="h-40 rounded-[18px]" /></li>;
  const claimable = b.claimableRebate + b.claimableRefund;
  return (
    <li className="flex flex-col gap-4 rounded-[18px] border border-border bg-card p-5" data-testid={`buyer-row-${orderId}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link className="font-display text-[1.45rem] leading-tight hover:underline" href={orderHref(chainId, orderId)}><OrderTitle orderId={orderId} offerHash={o.offerHash} /></Link>
        <StatusBadge status={o.status} />
      </div>
      <FundingBar funded={o.totalUnits} min={o.minUnits} max={o.maxUnits} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[0.9rem] sm:grid-cols-3">
        <div><dt className="t-label">Units</dt><dd className="tabular">{b.units}</dd></div>
        <div><dt className="t-label">Deposited</dt><dd><Amount value={b.deposited} symbol={sym} /></dd></div>
        <div>
          <dt className="t-label">Price</dt>
          <dd>
            {isUncharged(o.status) ? (
              <span className="text-muted-foreground">Not charged: full refund</span>
            ) : (
              <><span className="text-muted-foreground">{o.accepted ? "Final price " : "Provisional "}</span><Amount value={o.currentPrice} /></>
            )}
          </dd>
        </div>
      </dl>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <span className="t-meta">{fundingLine(o.status, Number(o.fundingDeadline), o.totalUnits >= o.maxUnits)}</span>
        <div className="flex flex-wrap items-center gap-3">
          {claimable > 0n ? (
            <Link href={orderHref(chainId, orderId)} className={actionPrimary}>Claim <Amount value={claimable} symbol={sym} /></Link>
          ) : b.rebateClaimed || b.refundClaimed ? (
            <span className="text-sm font-medium text-success">{b.refundClaimed ? "Refund claimed" : "Rebate claimed"}</span>
          ) : (
            <Link href={orderHref(chainId, orderId)} className={actionOutline}>View order</Link>
          )}
          <Link href={receiptHref(chainId, orderId)} className="text-sm text-muted-foreground underline-offset-4 hover:underline">Receipt</Link>
        </div>
      </div>
    </li>
  );
}

/** Headline numbers for the connected wallet, all from live contract reads. */
function DashboardTiles({ chainId, buyerIds, merchantIds, account }: { chainId: number; buyerIds: bigint[]; merchantIds: bigint[]; account: Address }) {
  const buyerViews = useOrderViews(chainId, buyerIds);
  const merchantViews = useOrderViews(chainId, merchantIds);
  const buyers = useBuyers(chainId, buyerIds, account);
  const sym = tokenSymbol(chainId);
  const held = buyerIds.reduce((sum, id, i) => {
    const v = buyerViews.data?.find((x) => x.orderId === id);
    const p = buyers.positions[i];
    return v && p && (v.status === "OPEN" || v.status === "AWAITING_ACCEPTANCE") ? sum + p.deposited : sum;
  }, 0n);
  const proceeds = (merchantViews.data ?? []).reduce((sum, o) => (o.accepted && !o.merchantClaimed ? sum + o.merchantEntitlement : sum), 0n);
  const tile = (label: string, value: React.ReactNode, testid: string) => (
    <div className="rounded-[18px] border border-border bg-card px-5 py-4" data-testid={testid}>
      <p className="t-label">{label}</p>
      <p className="mt-2 font-display text-[2rem] leading-none tabular">{value}</p>
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tile("Orders joined", buyerIds.length, "tile-joined")}
      {tile("Held in open orders", <Amount value={held} symbol={sym} className="[&>span]:font-sans [&>span]:text-sm" />, "tile-held")}
      {tile("Offers created", merchantIds.length, "tile-created")}
      {tile("Proceeds to withdraw", <Amount value={proceeds} symbol={sym} className="[&>span]:font-sans [&>span]:text-sm" />, "tile-proceeds")}
    </div>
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
  if (views.isLoading) return <Skeleton className="h-40 rounded-[18px]" />;
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {views.data?.map((o) => {
        const awaiting = o.status === "AWAITING_ACCEPTANCE";
        const failed = o.status === "FAILED_MINIMUM" || o.status === "FAILED_ACCEPTANCE";
        return (
          <li key={o.orderId.toString()} className={`flex flex-col gap-4 rounded-[18px] border bg-card p-5 ${awaiting ? "border-warning/50" : "border-border"}`} data-testid={`merchant-row-${o.orderId}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <Link href={orderHref(chainId, o.orderId)} className="font-display text-[1.45rem] leading-tight hover:underline"><OrderTitle orderId={o.orderId} offerHash={o.offerHash} /></Link>
              <StatusBadge status={o.status} />
            </div>
            <FundingBar funded={o.totalUnits} min={o.minUnits} max={o.maxUnits} />
            <p className="text-[0.9rem]">
              {awaiting ? <span className="font-medium text-warning">Accept before {formatDateTime(o.acceptanceDeadline).local} ({relativeTime(o.acceptanceDeadline)}), or buyers are refunded.</span> : null}
              {o.status === "OPEN" ? <span className="text-muted-foreground">Funding closes {relativeTime(o.fundingDeadline)}.</span> : null}
              {o.accepted ? <span>{o.merchantClaimed ? "Withdrawn " : "Claimable "}<Amount value={o.merchantEntitlement} symbol={sym} /></span> : null}
              {failed ? <span className="text-muted-foreground">Failed: buyers claim full refunds; no proceeds</span> : null}
              {o.status === "CANCELLED" ? <span className="text-muted-foreground">Cancelled before anyone joined.</span> : null}
            </p>
            <div className="mt-auto flex justify-end border-t border-border pt-4">
              <Link href={orderHref(chainId, o.orderId)} className={awaiting || (o.accepted && !o.merchantClaimed) ? actionPrimary : actionOutline}>
                {awaiting ? "Review and accept" : o.accepted && !o.merchantClaimed ? "Withdraw proceeds" : "Manage"}
              </Link>
            </div>
          </li>
        );
      })}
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
      {orders.data ? <DashboardTiles chainId={chainId} buyerIds={orders.data.asBuyer} merchantIds={orders.data.asMerchant} account={address} /> : null}
      {orders.data && orders.data.asBuyer.length > 0 ? <ClaimSummary chainId={chainId} ids={orders.data.asBuyer} account={address} /> : null}
      <section className="space-y-4" aria-labelledby="joined-heading">
        <h2 id="joined-heading" className="font-display text-[1.75rem] leading-tight">Orders you joined</h2>
        <div>
          {orders.isLoading ? <Skeleton className="h-24" /> : orders.isError ? <Alert variant="danger">Could not load your orders from the API or the chain.</Alert> : orders.data!.asBuyer.length === 0 ? <p className="text-sm text-muted-foreground">You have not joined any orders on {dep.label}.</p> : (
            <ul className="grid gap-4 md:grid-cols-2">{orders.data!.asBuyer.map((id) => <BuyerRow key={id.toString()} chainId={chainId} orderId={id} account={address} />)}</ul>
          )}
        </div>
      </section>
      <section className="space-y-4" aria-labelledby="created-heading">
        <h2 id="created-heading" className="font-display text-[1.75rem] leading-tight">Offers you created</h2>
        <div>
          {orders.isLoading ? <Skeleton className="h-24" /> : orders.data && orders.data.asMerchant.length > 0 ? <MerchantRows chainId={chainId} ids={orders.data.asMerchant} /> : <p className="text-sm text-muted-foreground">No offers created from this wallet on {dep.label}. <Link href="/create" className="underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">Create one</Link>.</p>}
        </div>
      </section>
      <TestFaucet chainId={chainId} />
    </div>
  );
}
