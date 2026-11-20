"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { rebateFor } from "@cotally/shared";
import { useOrder } from "@/hooks/use-chain-reads";
import { useOrderEvents } from "@/hooks/use-events";
import { useOfferMetadata } from "@/hooks/use-metadata";
import { parseOrderRef, orderHref } from "@/lib/order-id";
import { deploymentFor, tokenSymbol } from "@/lib/config";
import { formatDateTime } from "@/lib/utils";
import { Alert } from "./ui/alert";
import { Skeleton } from "./ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Amount } from "./amount";
import { StatusBadge } from "./status-badge";
import { AddressDisplay, TxLink } from "./address";
import { IntegrityBanner } from "./order/offer-details";

export function ReceiptView() {
  const ref = parseOrderRef(useSearchParams().get("id"));
  const dep = deploymentFor(ref?.chainId);
  const order = useOrder(ref?.chainId, ref?.orderId);
  const events = useOrderEvents(ref?.chainId, ref?.orderId);
  const meta = useOfferMetadata(order.data?.offerHash);
  if (!ref) return <Alert variant="danger" title="Invalid receipt link">Receipt links look like <code>/receipt?id=1983:12</code>.</Alert>;
  if (!dep?.ordersAddress) return <Alert variant="warning" title="Network not available">{dep?.disabledReason ?? `Chain ${ref.chainId} is not enabled.`}</Alert>;
  if (order.isLoading) return <Skeleton className="h-96" />;
  if (order.isError) return <Alert variant="danger" title="Could not read this order from the chain">{/OrderNotFound/.test(String(order.error)) ? "This order does not exist." : "QIE RPC unavailable — retry shortly."}</Alert>;
  const o = order.data!;
  const sym = tokenSymbol(o.chainId);
  const totalRebates = o.accepted ? rebateFor(o.baseUnitPrice, o.clearingPrice, o.totalUnits) : 0n;
  const failed = o.status === "FAILED_MINIMUM" || o.status === "FAILED_ACCEPTANCE";
  const sum = (name: string) => (events.data?.events ?? []).filter((e) => e.eventName === name).reduce((s, e) => s + (e.amount ?? 0n), 0n);
  const row = (k: string, val: React.ReactNode, testid?: string) => (
    <div className="grid gap-1 border-t py-2.5 first:border-0 sm:grid-cols-[220px_1fr]" data-testid={testid}>
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="min-w-0">{val}</dd>
    </div>
  );
  return (
    <div className="space-y-6" data-testid="receipt">
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Public receipt · {dep.label}</p>
        <h1 className="text-2xl font-semibold tracking-tight">Order #{o.orderId.toString()} {meta.data?.status === "VERIFIED" ? `— ${meta.data.metadata.title}` : ""}</h1>
        <div className="flex flex-wrap items-center gap-2"><StatusBadge status={o.status} /><Link href={orderHref(o.chainId, o.orderId)} className="text-sm text-primary underline">Open order</Link></div>
      </div>
      {o.accepted ? <Alert variant="info" title="Financially accepted ≠ delivered">This receipt proves on-chain settlement terms only. It is not evidence that any product or service was delivered.</Alert> : null}
      {!dep.isProductionValue ? <Alert variant="warning">Test network receipt — amounts are MockQUSDC with no value.</Alert> : null}
      <Card>
        <CardHeader><CardTitle>Live contract state</CardTitle></CardHeader>
        <CardContent>
          <dl className="text-sm">
            {row("Chain", `${dep.label} (chain ID ${o.chainId})`)}
            {row("Contract", <AddressDisplay address={o.contract} chainId={o.chainId} full label="contract" />)}
            {row("Order ID", o.orderId.toString())}
            {row("Merchant", <AddressDisplay address={o.merchant} chainId={o.chainId} full label="merchant" />)}
            {row("Payout recipient", <AddressDisplay address={o.payoutRecipient} chainId={o.chainId} full label="payout" />)}
            {row("Offer hash", <span className="break-all font-mono text-xs">{o.offerHash}</span>)}
            {row("Description integrity", <IntegrityBanner meta={meta.data} />)}
            {row("Base (deposit) price", <Amount value={o.baseUnitPrice} symbol={sym} />)}
            {row("Funded units", `${o.totalUnits} (min ${o.minUnits}, max ${o.maxUnits})`, "r-units")}
            {row("Total deposits", <Amount value={o.totalDeposits} symbol={sym} />, "r-deposits")}
            {row("Clearing price", o.accepted ? <Amount value={o.clearingPrice} symbol={sym} /> : <span className="text-muted-foreground">Not final (order not accepted)</span>, "r-clearing")}
            {row("Merchant entitlement", o.accepted ? <><Amount value={o.merchantEntitlement} symbol={sym} /> {o.merchantClaimed ? "· withdrawn" : "· not yet withdrawn"}</> : "0 (no acceptance)", "r-merchant")}
            {row("Total buyer rebate entitlement", <Amount value={totalRebates} symbol={sym} />, "r-rebates")}
            {row("Refundable", failed ? <>Yes — all deposits refundable (<Amount value={o.totalDeposits} symbol={sym} />)</> : "No", "r-refundable")}
            {row("Withdrawn so far", <Amount value={o.totalWithdrawn} symbol={sym} />)}
            {row("Still held for this order", <Amount value={o.totalDeposits - o.totalWithdrawn} symbol={sym} />)}
            {row("Conservation check", o.accepted ? (o.merchantEntitlement + totalRebates === o.totalDeposits ? "✓ deposits = merchant entitlement + rebates" : "✗ MISMATCH") : failed ? "deposits = refund entitlements" : "—", "r-conservation")}
            {row("Deadlines", `Funding ${formatDateTime(o.fundingDeadline).utc} · Acceptance ${formatDateTime(o.acceptanceDeadline).utc}`)}
            {row("Read at block", o.readAtBlock.toString())}
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Transaction evidence</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {events.isLoading ? <Skeleton className="h-24" /> : events.isError ? <Alert variant="warning">Transaction history unavailable (API and RPC log scan failed). Live state above is unaffected.</Alert> : (
            <>
              <p className="text-xs text-muted-foreground">
                Source: {events.data!.source === "indexer" ? `indexer, up to block ${events.data!.freshness?.lastIndexedBlock}` : "direct eth_getLogs scan"}{!events.data!.complete ? " (recent blocks only — older history not scanned)" : ""}.
                Withdrawn per events: proceeds <Amount value={sum("MerchantProceedsClaimed")} />, rebates <Amount value={sum("RebateClaimed")} />, refunds <Amount value={sum("RefundClaimed")} />.
              </p>
              <ol className="space-y-2" data-testid="receipt-events">
                {events.data!.events.map((e) => (
                  <li key={`${e.transactionHash}-${e.logIndex}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
                    <span className="font-medium">{e.eventName}</span>
                    <span className="text-xs text-muted-foreground">block {e.blockNumber.toString()}{e.units != null ? ` · ${e.units} units` : ""}{e.amount != null ? " · " : ""}{e.amount != null ? <Amount value={e.amount} symbol={sym} /> : null}</span>
                    <TxLink hash={e.transactionHash} chainId={o.chainId} label="tx" />
                  </li>
                ))}
              </ol>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
