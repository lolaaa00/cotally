"use client";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { DELIVERY_DISCLAIMER, formatTokenAmount, type OfferMetadata } from "@cotally/shared";
import type { OrderView } from "@/hooks/use-chain-reads";
import type { MetadataState } from "@/hooks/use-metadata";
import { apiFetch } from "@/lib/api";
import { tokenSymbol } from "@/lib/config";
import { activeTierLabel, formatDateTime, isUncharged, unitCount } from "@/lib/utils";
import { Alert } from "../ui/alert";
import { AddressDisplay } from "../address";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Skeleton } from "../ui/skeleton";

export function IntegrityBanner({ meta }: { meta: MetadataState | undefined }) {
  if (!meta) return <Skeleton className="h-14" />;
  switch (meta.status) {
    case "VERIFIED":
      return (
        <p className="flex items-start gap-3 border-l-[3px] border-success py-1 pl-4 text-sm text-success" data-testid="integrity-verified">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Description matches the hash committed on-chain. <span className="text-muted-foreground">(This proves the text is unchanged, not that it is true.)</span></span>
        </p>
      );
    case "METADATA_HASH_MISMATCH":
      return (
        <Alert variant="danger" title="Integrity warning: description does not match the on-chain hash" live>
          The description served for this order was altered or substituted. Do not rely on it. The financial terms below are read directly from the contract.
        </Alert>
      );
    case "METADATA_INVALID":
      return <Alert variant="danger" title="Integrity warning: description is malformed">{meta.reason}. Financial terms below come from the contract.</Alert>;
    case "METADATA_MISSING":
      return <Alert variant="warning" title="Description unavailable">No description matching this order&apos;s committed hash is stored. The on-chain financial terms below are still authoritative.</Alert>;
    case "API_UNAVAILABLE":
      return <Alert variant="warning" title="Description service unavailable">The COTALLY API could not be reached, so the product description cannot be shown. All amounts, deadlines and claims below are read directly from the contract.</Alert>;
  }
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="border-t border-border pt-3"><dt className="t-label">{label}</dt><dd className="mt-1.5 first-letter:uppercase">{children}</dd></div>
);

function MetadataBody({ m }: { m: OfferMetadata }) {
  // The merchant image (if any) is shown in the page lead, so it is not repeated here.
  return (
    <section className="space-y-10" aria-label="About this offer">
      <div>
        <h2 className="t-label">About this offer</h2>
        <p className="mt-4 whitespace-pre-line text-[1.1875rem] leading-[1.6]">{m.description}</p>
      </div>
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <Fact label="Product type">{m.productType.replace(/_/g, " ")}</Fact>
        <Fact label="Unit">{m.unitLabel}</Fact>
        <Fact label="Fulfilment method">{m.fulfilment.method.replace(/_/g, " ")}</Fact>
        <Fact label="Merchant's timeline">{m.fulfilment.timeline}</Fact>
        {m.merchantDisplayName ? <Fact label="Merchant name">{m.merchantDisplayName}<span className="t-meta block">Given by the merchant, not an identity check.</span></Fact> : null}
      </dl>
      <div className="grid gap-8 sm:grid-cols-2">
        <div>
          <h3 className="t-label">Fulfilment details</h3>
          <p className="mt-2 whitespace-pre-line">{m.fulfilment.details}</p>
          <p className="t-meta mt-1">Merchant-provided, unverified.</p>
        </div>
        <div>
          <h3 className="t-label">Merchant terms</h3>
          <p className="mt-2 whitespace-pre-line">{m.merchantTerms}</p>
        </div>
      </div>
      <p className="rounded-[14px] border border-border bg-muted/60 px-5 py-4 text-sm leading-relaxed">{DELIVERY_DISCLAIMER}</p>
    </section>
  );
}

export function MerchantProfile({ address, chainId }: { address: string; chainId: number }) {
  const q = useQuery({
    queryKey: ["profile", address],
    retry: 0,
    staleTime: 60_000,
    // null means the merchant has no public profile.
    queryFn: async () => (await apiFetch<{ display_name: string; bio: string; website: string } | null>(`/merchants/${address}`)).data,
  });
  return (
    <div className="space-y-2 border-t border-border pt-5 text-sm">
      <p className="t-label">Merchant wallet (on-chain)</p>
      <AddressDisplay address={address} chainId={chainId} full label="merchant address" />
      {q.data ? (
        <p className="t-meta">
          Self-described profile: <strong>{q.data.display_name}</strong>
          {q.data.website ? <> · <a href={q.data.website} target="_blank" rel="noopener noreferrer nofollow" className="underline">{new URL(q.data.website).host}</a></> : null}
          <span className="ml-1 text-muted-foreground">(unverified, not an identity check)</span>
        </p>
      ) : null}
    </div>
  );
}

export function TermsTable({ o }: { o: OrderView }) {
  const sym = tokenSymbol(o.chainId);
  const rows = [{ from: 1, to: (o.tiers[0]?.thresholdUnits ?? o.maxUnits + 1) - 1, price: o.baseUnitPrice }].concat(
    o.tiers.map((t, i) => ({ from: t.thresholdUnits, to: (o.tiers[i + 1]?.thresholdUnits ?? o.maxUnits + 1) - 1, price: t.pricePerUnit })),
  );
  const activeIdx = rows.findLastIndex((r) => o.totalUnits >= r.from);
  const activeLabel = activeTierLabel(o.status, o.priceIsFinal);
  const uncharged = isUncharged(o.status);
  const fd = formatDateTime(o.fundingDeadline);
  const ad = formatDateTime(o.acceptanceDeadline);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Committed on-chain terms</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6 text-sm">
        <table className="w-full tabular" data-testid="tier-table">
          <caption className="sr-only">Unit price by total funded units</caption>
          <thead className="text-left">
            <tr>
              <th className="t-label pb-3 font-normal">Total units funded</th>
              <th className="t-label pb-3 font-normal">Price per unit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border border-y border-border">
            {rows.map((r, i) => (
              <tr key={r.from} className={i !== activeIdx ? "" : o.priceIsFinal ? "bg-success-bg shadow-[inset_3px_0_0_var(--success)]" : uncharged ? "bg-muted/60 shadow-[inset_3px_0_0_var(--border)]" : "bg-accent/70 shadow-[inset_3px_0_0_var(--ring)]"}>
                <td className="py-3.5 pl-4 text-base">{r.from === r.to ? r.from : `${r.from} – ${r.to}`}</td>
                <td className="py-3.5">
                  <span className="font-display text-[1.6rem] leading-none">{formatTokenAmount(r.price)}</span> <span className="text-muted-foreground">{sym}</span>
                  {i === 0 ? <span className="ml-1 text-xs text-muted-foreground">(deposit price)</span> : null}
                  {i === activeIdx && activeLabel ? <span className="ml-2 text-xs font-medium" data-testid="active-tier-label">{activeLabel}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <Fact label="Minimum to succeed"><span className="tabular">{unitCount(o.minUnits)}</span></Fact>
          <Fact label="Maximum (sells out at)"><span className="tabular">{unitCount(o.maxUnits)}</span></Fact>
          <Fact label="Funding deadline">{fd.local}<br /><span className="t-meta">{fd.utc}</span></Fact>
          <Fact label="Merchant must accept before">{ad.local}<br /><span className="t-meta">{ad.utc}</span></Fact>
        </dl>
        <div className="space-y-1.5 border-t border-border pt-3">
          <p className="t-label">Fixed payout address</p>
          <AddressDisplay address={o.payoutRecipient} chainId={o.chainId} full label="payout address" />
        </div>
        <div className="space-y-1.5 border-t border-border pt-3">
          <p className="t-label">Offer hash</p>
          <p className="break-all font-mono text-xs text-muted-foreground">{o.offerHash}</p>
        </div>
        <p className="t-meta">If the order sells out before the funding deadline it closes immediately and the merchant may accept early.</p>
      </CardContent>
    </Card>
  );
}

export function OfferDescription({ meta }: { meta: MetadataState | undefined }) {
  if (meta?.status !== "VERIFIED") return null;
  return <MetadataBody m={meta.metadata} />;
}
