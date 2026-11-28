"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Receipt, RefreshCw } from "lucide-react";
import { STATUS_COPY, deriveStatus, STATUS_KEYS } from "@cotally/shared";
import { useOrder, useVerifiedDeployment } from "@/hooks/use-chain-reads";
import { useOfferMetadata } from "@/hooks/use-metadata";
import { parseOrderRef, receiptHref } from "@/lib/order-id";
import { deploymentFor, tokenSymbol } from "@/lib/config";
import { relativeTime } from "@/lib/utils";
import { Alert } from "../ui/alert";
import { Skeleton } from "../ui/skeleton";
import { Card, CardContent } from "../ui/card";
import { Button, buttonVariants } from "../ui/button";
import { Amount } from "../amount";
import { StatusBadge } from "../status-badge";
import { CopyButton } from "../address";
import { IntegrityBanner, MerchantProfile, OfferDescription, TermsTable } from "./offer-details";
import { Checkout } from "./checkout";
import { BuyerPosition, MerchantPanel } from "./settlement";
import { PriceLadder } from "../price-ladder";

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function OrderPageClient() {
  const params = useSearchParams();
  const ref = parseOrderRef(params.get("id"));
  const dep = deploymentFor(ref?.chainId);
  const order = useOrder(ref?.chainId, ref?.orderId);
  const verified = useVerifiedDeployment(ref?.chainId);
  const meta = useOfferMetadata(order.data?.offerHash);
  const now = useNow();
  const [qtyText, setQtyText] = useState("1");

  if (!ref) return <Alert variant="danger" title="Invalid order link">Order links look like <code>/order?id=1983:12</code> (chain ID, then order ID).</Alert>;
  if (!dep) return <Alert variant="danger" title="Network not enabled">Chain {ref.chainId} is not enabled in this build.</Alert>;
  if (!dep.ordersAddress) return <Alert variant="warning" title={`COTALLY is not deployed on ${dep.label}`}>{dep.disabledReason}</Alert>;
  if (order.isLoading) return <div className="space-y-4" aria-busy><Skeleton className="h-10 w-2/3" /><Skeleton className="h-64" /></div>;
  if (order.isError) {
    const notFound = /OrderNotFound/.test(String(order.error));
    return (
      <Alert variant="danger" title={notFound ? "Order not found" : "Could not read the order from the chain"}>
        {notFound ? `Order #${ref.orderId} does not exist on ${dep.label}.` : "The QIE RPC did not respond. Your funds are unaffected; retry shortly."}
        <div className="pt-2"><Button size="sm" variant="outline" onClick={() => order.refetch()}><RefreshCw /> Retry</Button></div>
      </Alert>
    );
  }
  const o = order.data!;
  const title = meta.data?.status === "VERIFIED" ? meta.data.metadata.title : `Order #${o.orderId}`;
  // Between 15s refreshes, derive status from the chain clock delta so deadline crossings show immediately.
  const chainNow = o.chainTime + BigInt(Math.max(0, Math.floor((now - (order.dataUpdatedAt || now)) / 1000)));
  const liveStatus = STATUS_KEYS[deriveStatus(o, chainNow)]!;
  const sym = tokenSymbol(o.chainId);
  const shareUrl = typeof window !== "undefined" ? window.location.href : "";

  return (
    <div className="space-y-6">
      {dep.isProductionValue ? null : <Alert variant="info" title={`${dep.label} — test environment`}>Payments use MockQUSDC, a test token with no value.</Alert>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{dep.label} · Order #{o.orderId.toString()}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl" data-testid="order-title">{title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={liveStatus} />
            <span className="text-xs text-muted-foreground">read at block {o.readAtBlock.toString()}</span>
          </div>
        </div>
        <div className="flex gap-2">
          <span className="inline-flex items-center rounded-md border px-2 text-xs">Share <CopyButton value={shareUrl} label="order link" /></span>
          <Link href={receiptHref(o.chainId, o.orderId)} className={buttonVariants({ variant: "outline", size: "sm" })}><Receipt /> Receipt</Link>
        </div>
      </div>
      <p className="text-sm text-muted-foreground" data-testid="status-detail">{STATUS_COPY[liveStatus].detail}</p>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <IntegrityBanner meta={meta.data} />
          <OfferDescription meta={meta.data} />
          <MerchantProfile address={o.merchant} chainId={o.chainId} />
          <TermsTable o={o} />
        </div>
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3 pt-5 text-sm">
              <div className="flex items-baseline justify-between">
                <span className="text-muted-foreground">Funded</span>
                <span className="tabular text-lg font-semibold" data-testid="funded-units">{o.totalUnits} / {o.maxUnits}</span>
              </div>
              <PriceLadder
                baseUnitPrice={o.baseUnitPrice}
                tiers={o.tiers}
                minUnits={o.minUnits}
                maxUnits={o.maxUnits}
                funded={o.totalUnits}
                preview={liveStatus === "OPEN" && /^\d{1,5}$/.test(qtyText) ? Math.min(Number(qtyText), o.maxUnits - o.totalUnits) : 0}
                symbol={sym}
                final={o.priceIsFinal}
              />
              <p className="text-xs text-muted-foreground">Minimum {o.minUnits} units {o.totalUnits >= o.minUnits ? "reached" : `· ${o.minUnits - o.totalUnits} more needed`}</p>
              <div className="flex justify-between"><span className="text-muted-foreground">{o.priceIsFinal ? "Final clearing price" : "Current provisional price"}</span><span data-testid="current-price"><Amount value={o.currentPrice} symbol={sym} /></span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Total deposits held</span><Amount value={o.totalDeposits - o.totalWithdrawn} symbol={sym} /></div>
              <div className="flex justify-between" data-testid="pool-backing">
                <span className="text-muted-foreground">Contract backing</span>
                {o.pool.deficit > 0n ? <span className="font-medium text-danger">Short by <Amount value={o.pool.deficit} symbol={sym} /></span> : <span>Fully backed</span>}
              </div>
              {liveStatus === "OPEN" ? <p className="text-xs">Funding closes {relativeTime(o.fundingDeadline, now)}{o.totalUnits === o.maxUnits ? "" : " (or as soon as it sells out)"}.</p> : null}
              {liveStatus === "AWAITING_ACCEPTANCE" ? <p className="text-xs">Merchant acceptance window ends {relativeTime(o.acceptanceDeadline, now)}. If it passes, all buyers can claim full refunds.</p> : null}
            </CardContent>
          </Card>
          {liveStatus === "OPEN" ? <Checkout o={o} verified={verified.data ?? { state: "loading" }} qtyText={qtyText} setQtyText={setQtyText} /> : null}
          <BuyerPosition o={o} verified={verified.data ?? { state: "loading" }} />
          <MerchantPanel o={o} verified={verified.data ?? { state: "loading" }} />
          {verified.data?.state === "failed" ? <Alert variant="danger" title="Deployment verification failed">{verified.data.reason}. Financial actions are disabled.</Alert> : null}
        </div>
      </div>
    </div>
  );
}
