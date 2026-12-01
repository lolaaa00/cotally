"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { rebateFor } from "@cotally/shared";
import { useOrder } from "@/hooks/use-chain-reads";
import { useOrderEvents } from "@/hooks/use-events";
import { useMetadataSettled, useOfferMetadata } from "@/hooks/use-metadata";
import { parseOrderRef, orderHref } from "@/lib/order-id";
import { deploymentFor, tokenSymbol } from "@/lib/config";
import { formatDateTime, unitCount } from "@/lib/utils";
import { Alert } from "./ui/alert";
import { Skeleton } from "./ui/skeleton";
import { Amount } from "./amount";
import { StatusBadge } from "./status-badge";
import { AddressDisplay, TxLink } from "./address";
import { IntegrityBanner } from "./order/offer-details";
import { ReceiptSkeleton } from "./order/page-skeleton";

export function ReceiptView() {
  const ref = parseOrderRef(useSearchParams().get("id"));
  const dep = deploymentFor(ref?.chainId);
  const order = useOrder(ref?.chainId, ref?.orderId);
  const events = useOrderEvents(ref?.chainId, ref?.orderId);
  const meta = useOfferMetadata(order.data?.offerHash);
  const ready = useMetadataSettled(Boolean(order.data), meta.isPending);
  if (!ref) return <Alert variant="danger" title="Invalid receipt link">Receipt links look like <code>/receipt?id=1990:12</code>.</Alert>;
  if (!dep?.ordersAddress) return <Alert variant="warning" title="Network not available">{dep?.disabledReason ?? `Chain ${ref.chainId} is not enabled.`}</Alert>;
  if (order.isLoading) return <ReceiptSkeleton />;
  if (order.isError) return <Alert variant="danger" title="Could not read this order from the chain">{/OrderNotFound/.test(String(order.error)) ? "This order does not exist." : "The QIE RPC is not responding. Please retry shortly."}</Alert>;
  // Wait (briefly) for the description so its title and integrity row do not shift the receipt.
  if (!ready) return <ReceiptSkeleton />;
  const o = order.data!;
  const sym = tokenSymbol(o.chainId);
  const totalRebates = o.accepted ? rebateFor(o.baseUnitPrice, o.clearingPrice, o.totalUnits) : 0n;
  const failed = o.status === "FAILED_MINIMUM" || o.status === "FAILED_ACCEPTANCE";
  const sum = (name: string) => (events.data?.events ?? []).filter((e) => e.eventName === name).reduce((s, e) => s + (e.amount ?? 0n), 0n);
  const row = (k: string, val: React.ReactNode, testid?: string) => (
    <div className="grid gap-1 border-t border-border py-3.5 sm:grid-cols-[230px_1fr] sm:gap-6" data-testid={testid}>
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="min-w-0">{val}</dd>
    </div>
  );
  const group = (label: string, rows: React.ReactNode) => (
    <section className="grid gap-4 lg:grid-cols-12">
      <h2 className="t-label pt-4 lg:col-span-3">{label}</h2>
      <dl className="border-b border-border text-[0.95rem] lg:col-span-9">{rows}</dl>
    </section>
  );
  const balanced = o.accepted && o.merchantEntitlement + totalRebates === o.totalDeposits;
  return (
    <div className="space-y-14 sm:space-y-20" data-testid="receipt">
      <header className="space-y-5">
        <p className="t-label">Public receipt · {dep.label}</p>
        <h1 className="max-w-4xl text-[clamp(2.4rem,5vw,4.25rem)] leading-[0.98] tracking-[-0.02em]">
          Order #{o.orderId.toString()}{" "}
          {meta.data?.status === "VERIFIED" ? <span className="block text-muted-foreground"><em>{meta.data.metadata.title}</em></span> : null}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={o.status} />
          <Link href={orderHref(o.chainId, o.orderId)} className="text-sm font-medium underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">Open order</Link>
          <span className="t-meta">Read at block <span className="tabular">{o.readAtBlock.toString()}</span></span>
        </div>
      </header>

      {o.accepted || !dep.isProductionValue ? (
        <div className="space-y-3">
          {o.accepted ? <Alert variant="info" title="Financially accepted ≠ delivered">This receipt proves on-chain settlement terms only. It is not evidence that any product or service was delivered.</Alert> : null}
          {!dep.isProductionValue ? <Alert variant="warning">Test network receipt. Amounts are in MockQUSDC, which has no value.</Alert> : null}
        </div>
      ) : null}

      {/* The settlement as one equation: where every deposited unit of value goes. */}
      <section aria-label="Settlement summary" className="rounded-[22px] border border-border bg-card px-6 py-8 sm:px-10 sm:py-10">
        <p className="t-label">{o.accepted ? "Settlement" : failed ? "Refunds" : "Deposits held"}</p>
        <div className="mt-6 grid gap-8 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-end">
          <div>
            <p className="t-meta">Total deposits</p>
            <p className="mt-2 font-display text-[clamp(2.25rem,4vw,3.25rem)] leading-none"><Amount value={o.totalDeposits} symbol={sym} className="[&>span]:ml-2 [&>span]:font-sans [&>span]:text-base" /></p>
          </div>
          {o.accepted ? (
            <>
              <span aria-hidden className="hidden pb-2 font-display text-4xl text-muted-foreground sm:block">=</span>
              <div>
                <p className="t-meta">To the merchant · {o.totalUnits} × <Amount value={o.clearingPrice} /></p>
                <p className="mt-2 font-display text-[clamp(2.25rem,4vw,3.25rem)] leading-none"><Amount value={o.merchantEntitlement} symbol={sym} className="[&>span]:ml-2 [&>span]:font-sans [&>span]:text-base" /></p>
              </div>
              <span aria-hidden className="hidden pb-2 font-display text-4xl text-muted-foreground sm:block">+</span>
              <div>
                <p className="t-meta">Back to buyers as rebates</p>
                <p className="mt-2 font-display text-[clamp(2.25rem,4vw,3.25rem)] leading-none"><Amount value={totalRebates} symbol={sym} className="[&>span]:ml-2 [&>span]:font-sans [&>span]:text-base" /></p>
              </div>
            </>
          ) : (
            <p className="text-[1.0625rem] leading-relaxed text-muted-foreground sm:col-span-4">
              {failed ? "The order failed, so every deposit is refundable in full to the buyer who made it." : "Nothing is final until funding closes and the merchant accepts. Until then the price shown on the order is provisional."}
            </p>
          )}
        </div>
        {o.accepted ? (
          <p className={`mt-8 flex items-center gap-2 border-t border-border pt-5 text-sm ${balanced ? "text-success" : "text-danger"}`}>
            {balanced ? "✓ Balanced to the base unit: deposits equal merchant entitlement plus rebates." : "✗ Mismatch between deposits and entitlements."}
          </p>
        ) : null}
      </section>

      <div className="space-y-12">
        {group("Parties and terms", <>
          {row("Chain", `${dep.label} (chain ID ${o.chainId})`)}
          {row("Contract", <AddressDisplay address={o.contract} chainId={o.chainId} full label="contract" />)}
          {row("Order ID", o.orderId.toString())}
          {row("Merchant", <AddressDisplay address={o.merchant} chainId={o.chainId} full label="merchant" />)}
          {row("Payout recipient", <AddressDisplay address={o.payoutRecipient} chainId={o.chainId} full label="payout" />)}
          {row("Offer hash", <span className="break-all font-mono text-xs text-muted-foreground">{o.offerHash}</span>)}
          {row("Description integrity", <IntegrityBanner meta={meta.data} />)}
        </>)}
        {group("Live contract state", <>
          {row("Base (deposit) price", <Amount value={o.baseUnitPrice} symbol={sym} />)}
          {row("Funded units", `${o.totalUnits} (min ${o.minUnits}, max ${o.maxUnits})`, "r-units")}
          {row("Total deposits", <Amount value={o.totalDeposits} symbol={sym} />, "r-deposits")}
          {row("Clearing price", o.accepted ? <Amount value={o.clearingPrice} symbol={sym} /> : <span className="text-muted-foreground">Not final (order not accepted)</span>, "r-clearing")}
          {row("Merchant entitlement", o.accepted ? <><Amount value={o.merchantEntitlement} symbol={sym} /> {o.merchantClaimed ? "· withdrawn" : "· not yet withdrawn"}</> : "0 (no acceptance)", "r-merchant")}
          {row("Total buyer rebate entitlement", <Amount value={totalRebates} symbol={sym} />, "r-rebates")}
          {row("Refundable", failed ? <>Yes, every deposit is refundable (<Amount value={o.totalDeposits} symbol={sym} />)</> : "No", "r-refundable")}
          {row("Withdrawn so far", <Amount value={o.totalWithdrawn} symbol={sym} />)}
          {row("Still held for this order", <Amount value={o.totalDeposits - o.totalWithdrawn} symbol={sym} />)}
          {row("Conservation check", o.accepted ? (o.merchantEntitlement + totalRebates === o.totalDeposits ? "✓ deposits = merchant entitlement + rebates" : "✗ MISMATCH") : failed ? "deposits = refund entitlements" : "Not settled yet", "r-conservation")}
          {row("Deadlines", `Funding ${formatDateTime(o.fundingDeadline).utc} · Acceptance ${formatDateTime(o.acceptanceDeadline).utc}`)}
          {row("Read at block", o.readAtBlock.toString())}
        </>)}
        <section className="grid gap-4 lg:grid-cols-12">
          <h2 className="t-label pt-4 lg:col-span-3">Transaction evidence</h2>
          <div className="space-y-5 text-sm lg:col-span-9">
            {events.isLoading ? <Skeleton className="h-24" /> : events.isError ? <Alert variant="warning">Transaction history unavailable (API and RPC log scan failed). Live state above is unaffected.</Alert> : (
              <>
                <p className="t-meta border-t border-border pt-4">
                  Source: {events.data!.source === "indexer" ? `the search index, up to block ${events.data!.freshness?.lastIndexedBlock}` : "a direct scan of the chain"}{!events.data!.complete ? " (recent blocks only; older history was not scanned)" : ""}.
                  Withdrawn per events: proceeds <Amount value={sum("MerchantProceedsClaimed")} />, rebates <Amount value={sum("RebateClaimed")} />, refunds <Amount value={sum("RefundClaimed")} />.
                </p>
                <ol className="relative ml-1.5 border-l border-border" data-testid="receipt-events">
                  {events.data!.events.map((e) => (
                    <li key={`${e.transactionHash}-${e.logIndex}`} className="relative grid gap-x-6 gap-y-1 py-3 pl-6 md:grid-cols-[13.5rem_1fr]">
                      <span aria-hidden className="absolute -left-[5px] top-[1.15rem] size-[9px] rounded-full border border-foreground/40 bg-background" />
                      <span className="font-medium">{e.eventName}</span>
                      <span className="min-w-0 space-y-0.5">
                        <span className="t-meta block">block <span className="tabular">{e.blockNumber.toString()}</span>{e.units != null ? ` · ${unitCount(e.units)}` : ""}{e.amount != null ? " · " : ""}{e.amount != null ? <Amount value={e.amount} symbol={sym} /> : null}</span>
                        <span className="block truncate text-xs text-muted-foreground"><TxLink hash={e.transactionHash} chainId={o.chainId} label="tx" /></span>
                      </span>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
