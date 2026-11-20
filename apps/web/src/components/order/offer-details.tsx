"use client";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { DELIVERY_DISCLAIMER, formatTokenAmount, type OfferMetadata } from "@cotally/shared";
import type { OrderView } from "@/hooks/use-chain-reads";
import type { MetadataState } from "@/hooks/use-metadata";
import { apiFetch } from "@/lib/api";
import { tokenSymbol } from "@/lib/config";
import { formatDateTime } from "@/lib/utils";
import { Alert } from "../ui/alert";
import { AddressDisplay } from "../address";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Skeleton } from "../ui/skeleton";

export function IntegrityBanner({ meta }: { meta: MetadataState | undefined }) {
  if (!meta) return <Skeleton className="h-14" />;
  switch (meta.status) {
    case "VERIFIED":
      return (
        <p className="flex items-center gap-2 text-xs text-success" data-testid="integrity-verified">
          <ShieldCheck className="size-4" aria-hidden /> Description matches the hash committed on-chain. (This proves the text is unchanged — not that it is true.)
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

function MetadataBody({ m }: { m: OfferMetadata }) {
  return (
    <div className="space-y-4 text-sm">
      {m.imageUrl ? (
        // External merchant-provided image (unverified). Not optimised, lazy, no referrer.
        <img src={m.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-64 w-full rounded-lg border object-cover" />
      ) : null}
      <p className="whitespace-pre-line">{m.description}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Product type</dt><dd>{m.productType.replace(/_/g, " ")}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Unit</dt><dd>{m.unitLabel}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Fulfilment method</dt><dd>{m.fulfilment.method.replace(/_/g, " ")}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Merchant&apos;s timeline</dt><dd>{m.fulfilment.timeline}</dd></div>
      </dl>
      <div>
        <p className="text-xs text-muted-foreground">Fulfilment details (merchant-provided, unverified)</p>
        <p className="whitespace-pre-line">{m.fulfilment.details}</p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Merchant terms</p>
        <p className="whitespace-pre-line">{m.merchantTerms}</p>
      </div>
      <p className="rounded-md bg-muted p-3 text-xs">{DELIVERY_DISCLAIMER}</p>
    </div>
  );
}

export function MerchantProfile({ address, chainId }: { address: string; chainId: number }) {
  const q = useQuery({
    queryKey: ["profile", address],
    retry: 0,
    staleTime: 60_000,
    queryFn: async () => (await apiFetch<{ display_name: string; bio: string; website: string }>(`/merchants/${address}`)).data,
  });
  return (
    <div className="space-y-1 text-sm">
      <p className="text-xs text-muted-foreground">Merchant wallet (on-chain)</p>
      <AddressDisplay address={address} chainId={chainId} full label="merchant address" />
      {q.data ? (
        <p className="text-xs">
          Self-described profile: <strong>{q.data.display_name}</strong>
          {q.data.website ? <> · <a href={q.data.website} target="_blank" rel="noopener noreferrer nofollow" className="underline">{new URL(q.data.website).host}</a></> : null}
          <span className="ml-1 text-muted-foreground">(unverified — not an identity check)</span>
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
  const fd = formatDateTime(o.fundingDeadline);
  const ad = formatDateTime(o.acceptanceDeadline);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Committed on-chain terms</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <table className="w-full tabular" data-testid="tier-table">
          <caption className="sr-only">Unit price by total funded units</caption>
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="pb-2 font-medium">Total units funded</th>
              <th className="pb-2 font-medium">Price per unit</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r, i) => (
              <tr key={r.from} className={i === activeIdx && !o.priceIsFinal ? "bg-accent/60" : i === activeIdx && o.priceIsFinal ? "bg-success-bg" : ""}>
                <td className="py-2 pl-1">{r.from === r.to ? r.from : `${r.from} – ${r.to}`}</td>
                <td>
                  {formatTokenAmount(r.price)} {sym}
                  {i === 0 ? <span className="ml-1 text-xs text-muted-foreground">(deposit price)</span> : null}
                  {i === activeIdx ? <span className="ml-2 text-xs font-medium">{o.priceIsFinal ? "← final" : "← current (provisional)"}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">Minimum to succeed</dt><dd className="tabular">{o.minUnits} units</dd></div>
          <div><dt className="text-xs text-muted-foreground">Maximum (sells out at)</dt><dd className="tabular">{o.maxUnits} units</dd></div>
          <div><dt className="text-xs text-muted-foreground">Funding deadline</dt><dd>{fd.local}<br /><span className="text-xs text-muted-foreground">{fd.utc}</span></dd></div>
          <div><dt className="text-xs text-muted-foreground">Merchant must accept before</dt><dd>{ad.local}<br /><span className="text-xs text-muted-foreground">{ad.utc}</span></dd></div>
        </dl>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Fixed payout address</p>
          <AddressDisplay address={o.payoutRecipient} chainId={o.chainId} full label="payout address" />
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Offer hash</p>
          <p className="break-all font-mono text-xs">{o.offerHash}</p>
        </div>
        <p className="text-xs text-muted-foreground">If the order sells out before the funding deadline it closes immediately and the merchant may accept early.</p>
      </CardContent>
    </Card>
  );
}

export function OfferDescription({ meta }: { meta: MetadataState | undefined }) {
  if (meta?.status !== "VERIFIED") return null;
  return <MetadataBody m={meta.metadata} />;
}
