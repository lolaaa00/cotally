"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Receipt, RefreshCw } from "lucide-react";
import { STATUS_COPY, deriveStatus, STATUS_KEYS } from "@cotally/shared";
import { useOrder, useVerifiedDeployment } from "@/hooks/use-chain-reads";
import { useMetadataSettled, useOfferMetadata } from "@/hooks/use-metadata";
import { parseOrderRef, receiptHref } from "@/lib/order-id";
import { deploymentFor, tokenSymbol } from "@/lib/config";
import { formatDateTime, isUncharged, relativeTime, shortAddress, unitCount } from "@/lib/utils";
import { Alert } from "../ui/alert";
import { Card, CardContent } from "../ui/card";
import { Button, buttonVariants } from "../ui/button";
import { Amount } from "../amount";
import { StatusBadge } from "../status-badge";
import { CopyButton } from "../address";
import { IntegrityBanner, MerchantProfile, OfferDescription, TermsTable } from "./offer-details";
import { Checkout } from "./checkout";
import { BuyerPosition, MerchantPanel } from "./settlement";
import { PriceLadder } from "../price-ladder";
import { OfferImage } from "../brand/offer-image";
import { OrderPageSkeleton } from "./page-skeleton";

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
  const ready = useMetadataSettled(Boolean(order.data), meta.isPending);
  const now = useNow();
  const [qtyText, setQtyText] = useState("1");

  if (!ref) return <Alert variant="danger" title="Invalid order link">Order links look like <code>/order?id=1990:12</code> (chain ID, then order ID).</Alert>;
  if (!dep) return <Alert variant="danger" title="Network not enabled">Chain {ref.chainId} is not enabled in this build.</Alert>;
  if (!dep.ordersAddress) return <Alert variant="warning" title={`COTALLY is not deployed on ${dep.label}`}>{dep.disabledReason}</Alert>;
  if (order.isLoading) return <OrderPageSkeleton />;
  if (order.isError) {
    const notFound = /OrderNotFound/.test(String(order.error));
    return (
      <Alert variant="danger" title={notFound ? "Order not found" : "Could not read the order from the chain"}>
        {notFound ? `Order #${ref.orderId} does not exist on ${dep.label}.` : "The QIE RPC did not respond. Your funds are unaffected; retry shortly."}
        <div className="pt-2"><Button size="sm" variant="outline" onClick={() => order.refetch()}><RefreshCw /> Retry</Button></div>
      </Alert>
    );
  }
  // Wait (briefly) for the description so the image column and description do not push the page around.
  if (!ready) return <OrderPageSkeleton />;
  const o = order.data!;
  const title = meta.data?.status === "VERIFIED" ? meta.data.metadata.title : `Order #${o.orderId}`;
  // Between 15s refreshes, derive status from the chain clock delta so deadline crossings show immediately.
  const chainNow = o.chainTime + BigInt(Math.max(0, Math.floor((now - (order.dataUpdatedAt || now)) / 1000)));
  const liveStatus = STATUS_KEYS[deriveStatus(o, chainNow)]!;
  const sym = tokenSymbol(o.chainId);
  const shareUrl = typeof window !== "undefined" ? window.location.href : "";

  const media = meta.data?.status === "VERIFIED" ? meta.data.metadata : null;
  // The headline price must never imply a charge on an order that will not settle.
  const priceLabel = o.priceIsFinal
    ? { label: "Final clearing price", note: "Locked when the merchant accepted.", charged: true }
    : liveStatus === "OPEN"
      ? { label: "Everyone pays now", note: "Provisional until funding closes and the merchant accepts.", charged: true }
      : liveStatus === "AWAITING_ACCEPTANCE"
        ? { label: "Price if accepted", note: "Fixed if the merchant accepts before the acceptance deadline; otherwise everyone is refunded.", charged: true }
        : { label: "Not charged", note: liveStatus === "CANCELLED" ? "The merchant cancelled this offer before anyone joined." : "This order did not complete, so no one pays this price. Every deposit is refundable in full.", charged: false };

  return (
    <div className="space-y-12 sm:space-y-16">
      {dep.isProductionValue ? null : <Alert variant="info" title={`${dep.label}: test environment`}>Payments use MockQUSDC, a test token with no value.</Alert>}

      {/* Lead: the offer as a magazine opener. Merchant photo first, COTALLY artwork as the labelled fallback. */}
      <header className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-10">
        {media ? (
          <div className="media-frame aspect-[4/3] overflow-hidden rounded-[18px] bg-[#120d17] lg:col-span-5">
            <div className="media-inner h-full w-full"><OfferImage src={media.imageUrl} category={media.productType} alt={media.title} priority /></div>
          </div>
        ) : null}
        <div className={media ? "lg:col-span-7" : "lg:col-span-12"}>
          <p className="t-label">{dep.label} · Order #{o.orderId.toString()}</p>
          <h1 className="mt-4 max-w-4xl text-[clamp(2.4rem,5vw,4.25rem)] leading-[0.98] tracking-[-0.02em]" data-testid="order-title">{title}</h1>
          <p className="mt-3 t-meta" data-testid="sold-by">
            Sold by{" "}
            {media?.merchantDisplayName ? (
              <><strong>{media.merchantDisplayName}</strong> (name given by the merchant, not an identity check)</>
            ) : (
              <>merchant wallet <span className="font-mono">{shortAddress(o.merchant)}</span></>
            )}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <StatusBadge status={liveStatus} />
            <span className="t-meta">Read from the contract at block <span className="tabular">{o.readAtBlock.toString()}</span></span>
          </div>
          <p className="mt-5 max-w-2xl text-[1.0625rem] leading-relaxed text-muted-foreground" data-testid="status-detail">{STATUS_COPY[liveStatus].detail}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <span className="inline-flex h-9 items-center gap-1 rounded-full border border-foreground/20 pl-4 pr-1.5 text-sm">Share <CopyButton value={shareUrl} label="order link" /></span>
            <Link href={receiptHref(o.chainId, o.orderId)} className={buttonVariants({ variant: "outline", size: "sm" })}><Receipt /> Receipt</Link>
          </div>
        </div>
      </header>

      <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-12 lg:col-span-7">
          <IntegrityBanner meta={meta.data} />
          <OfferDescription meta={meta.data} />
          <MerchantProfile address={o.merchant} chainId={o.chainId} />
          <TermsTable o={o} />
        </div>
        <aside className="order-first space-y-4 lg:order-none lg:col-span-5" aria-label="Price and checkout">
          {/* The collective price: one number everyone pays, then the steps that move it. */}
          <Card className="overflow-hidden">
            <CardContent className="space-y-6 p-5 text-sm sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <div>
                  <p className="t-label">{priceLabel.label}</p>
                  <p className={`mt-2 font-display text-[2.75rem] leading-none tracking-[-0.02em] sm:text-[3.25rem] ${priceLabel.charged ? "" : "text-muted-foreground line-through decoration-1"}`}>
                    <span key={String(o.currentPrice)} className="value-in" data-testid="current-price"><Amount value={o.currentPrice} symbol={sym} className="[&>span]:ml-2 [&>span]:font-sans [&>span]:text-base" /></span>
                  </p>
                  <p className="t-meta mt-2">{priceLabel.note}</p>
                </div>
                {/* Usually wraps under the price (the note is long): keep label and value on one left edge. */}
                <div>
                  <p className="t-label">Funded</p>
                  <p className="mt-2 whitespace-nowrap text-2xl font-medium tabular" data-testid="funded-units">{o.totalUnits} / {o.maxUnits}</p>
                </div>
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
                closed={liveStatus !== "OPEN"}
                uncharged={isUncharged(liveStatus)}
              />
              <dl className="divide-y divide-border border-y border-border">
                <div className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">Minimum to succeed</dt><dd className="tabular">{unitCount(o.minUnits)} · {o.totalUnits >= o.minUnits ? "reached" : `${o.minUnits - o.totalUnits} more needed`}</dd></div>
                <div className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">Total deposits held</dt><dd><Amount value={o.totalDeposits - o.totalWithdrawn} symbol={sym} /></dd></div>
                <div className="flex justify-between gap-4 py-3" data-testid="pool-backing">
                  <dt className="text-muted-foreground">Contract backing</dt>
                  {o.pool.deficit > 0n ? <dd className="font-medium text-danger">Short by <Amount value={o.pool.deficit} symbol={sym} /></dd> : <dd>Fully backed</dd>}
                </div>
              </dl>
              {liveStatus === "OPEN" ? <p className="t-meta">Funding closes <strong>{relativeTime(o.fundingDeadline, now)}</strong>{o.totalUnits === o.maxUnits ? "" : " (or as soon as it sells out)"}.</p> : null}
              {liveStatus === "AWAITING_ACCEPTANCE" ? <p className="t-meta" data-testid="acceptance-window">Merchant acceptance window ends <strong>{relativeTime(o.acceptanceDeadline, now)}</strong> ({formatDateTime(o.acceptanceDeadline).local}). If the merchant has not accepted by then, every buyer can claim a full refund.</p> : null}
            </CardContent>
          </Card>
          {liveStatus === "OPEN" ? <Checkout o={o} verified={verified.data ?? { state: "loading" }} qtyText={qtyText} setQtyText={setQtyText} /> : null}
          <BuyerPosition o={o} verified={verified.data ?? { state: "loading" }} />
          <MerchantPanel o={o} verified={verified.data ?? { state: "loading" }} />
          {verified.data?.state === "failed" ? <Alert variant="danger" title="Deployment verification failed">{verified.data.reason}. Financial actions are disabled.</Alert> : null}
        </aside>
      </div>
    </div>
  );
}
