"use client";
import type { PointerEvent } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { ArrowRight, Database, Link2 } from "lucide-react";
import { cotallyOrdersAbi } from "@cotally/chain";
import { formatTokenAmount, priceAtUnits, PRODUCT_TYPES, STATUS_KEYS, type PriceTier, type StatusKey } from "@cotally/shared";
import type { PublicClient } from "viem";
import { apiFetch, type ApiOffer, type IndexerFreshness } from "@/lib/api";
import { deploymentFor, tokenSymbol } from "@/lib/config";
import { useNetworkStore } from "@/lib/store";
import { readOrderView } from "@/hooks/use-chain-reads";
import { useOfferMetadata } from "@/hooks/use-metadata";
import { OfferImage } from "./brand/offer-image";
import { SeatRing } from "./brand/seat-ring";
import { Badge } from "./ui/badge";
import { Skeleton } from "./ui/skeleton";
import { Alert } from "./ui/alert";
import { StatusBadge } from "./status-badge";
import { cardPriceLine, fundingLine, sortForDiscovery } from "@/lib/utils";

type Category = (typeof PRODUCT_TYPES)[number];

/** Pointer-following sheen on the media plate (see .media-frame). */
function onSheen(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
  e.currentTarget.style.setProperty("--my", `${((e.clientY - r.top) / Math.max(1, r.width * 0.8)) * 100}%`);
}

type Row = {
  orderId: string;
  title: string | null;
  integrity: string;
  status: StatusKey | null;
  totalUnits: number | null;
  minUnits: number;
  maxUnits: number;
  baseUnitPrice: bigint;
  tiers: PriceTier[];
  fundingDeadline: number;
  productType: string | null;
  offerHash: `0x${string}` | null;
};

/** Merchant name from the description, shown only after the browser re-checks it against the on-chain hash. */
function MerchantName({ offerHash }: { offerHash: `0x${string}` }) {
  const m = useOfferMetadata(offerHash);
  const name = m.data?.status === "VERIFIED" ? m.data.metadata.merchantDisplayName : undefined;
  return name ? <p className="t-meta mt-1.5">Listed by {name} (name given by the merchant)</p> : null;
}

/** The status-specific price line under the deposit (open: lowest price; closed: the actual outcome). */
function CardPriceNote({ id, line }: { id: string; line: ReturnType<typeof cardPriceLine> }) {
  if (!line) return null;
  const p = (v: bigint) => <strong className="tabular">{formatTokenAmount(v)}</strong>;
  const text =
    line.kind === "as-low-as" ? <>As low as {p(line.price)} with enough buyers</>
    : line.kind === "if-accepted" ? <>Price if the merchant accepts: {p(line.price)}</>
    : line.kind === "final" ? <>Final price {p(line.price)} for every unit</>
    : line.kind === "not-charged" ? <>Not charged: every deposit is refundable</>
    : <>Cancelled before anyone joined</>;
  return <p className="t-meta mt-1" data-testid={`offer-price-${id}`} data-kind={line.kind}>{text}</p>;
}

type Result = { rows: Row[]; source: "indexer" | "chain"; freshness?: IndexerFreshness; apiError?: string };

async function fromChain(client: PublicClient, chainId: number, contract: `0x${string}`, limit: number): Promise<Row[]> {
  const count = await client.readContract({ address: contract, abi: cotallyOrdersAbi, functionName: "orderCount" });
  const ids: bigint[] = [];
  for (let i = count; i > 0n && ids.length < limit; i--) ids.push(i);
  const views = await Promise.all(ids.map((id) => readOrderView(client, chainId, contract, id)));
  return views.map((v) => ({
    orderId: v.orderId.toString(),
    title: null,
    integrity: "NOT_CHECKED",
    status: v.status,
    totalUnits: v.totalUnits,
    minUnits: v.minUnits,
    maxUnits: v.maxUnits,
    baseUnitPrice: v.baseUnitPrice,
    tiers: [...v.tiers],
    fundingDeadline: Number(v.fundingDeadline),
    productType: null,
    offerHash: null,
  }));
}

export function OfferList({ limit = 12, compact = false }: { limit?: number; compact?: boolean }) {
  const viewChainId = useNetworkStore((s) => s.viewChainId);
  const dep = deploymentFor(viewChainId);
  const client = usePublicClient({ chainId: viewChainId as never });
  const q = useQuery<Result>({
    queryKey: ["offers", viewChainId, dep?.ordersAddress, limit],
    enabled: Boolean(dep),
    refetchInterval: 30_000,
    queryFn: async () => {
      if (!dep?.ordersAddress) return { rows: [], source: "chain" };
      let apiError: string | undefined;
      try {
        const { data, meta } = await apiFetch<ApiOffer[]>(`/offers?chainId=${viewChainId}&limit=${limit}`);
        const freshness = meta?.indexer as IndexerFreshness | undefined;
        if (freshness && !freshness.stale) {
          return {
            source: "indexer",
            freshness,
            rows: data.map((o) => ({
              orderId: o.orderId,
              title: o.title,
              integrity: o.integrity,
              status: (o.snapshot?.status as StatusKey | undefined) ?? null,
              totalUnits: o.snapshot?.totalUnits ?? null,
              minUnits: o.minUnits,
              maxUnits: o.maxUnits,
              baseUnitPrice: BigInt(o.baseUnitPrice),
              tiers: (o.tiers ?? []).map((t) => ({ thresholdUnits: t.thresholdUnits, pricePerUnit: BigInt(t.pricePerUnit) })),
              fundingDeadline: o.fundingDeadline,
              productType: o.integrity === "VERIFIED" ? o.productType : null,
              offerHash: o.integrity === "VERIFIED" ? (o.offerHash as `0x${string}`) : null,
            })),
          };
        }
        apiError = "The search index is catching up, so these listings are read straight from the contract.";
      } catch (e) {
        apiError = e instanceof Error ? e.message : "API unavailable";
      }
      const rows = await fromChain(client as PublicClient, viewChainId, dep.ordersAddress, limit);
      return { rows, source: "chain", apiError };
    },
  });

  if (!dep?.ordersAddress) {
    return (
      <Alert variant="info" title={`No COTALLY contract on ${dep?.label ?? "this network"}`}>
        {dep?.disabledReason ?? "Switch network to browse offers."}
      </Alert>
    );
  }
  if (q.isLoading) {
    return (
      <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3" aria-busy>
        {Array.from({ length: compact ? 3 : 6 }).map((_, i) => (
          <div key={i} className="space-y-4"><Skeleton className="aspect-[5/4] rounded-[6px]" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
        ))}
      </div>
    );
  }
  if (q.isError) return <Alert variant="danger" title="Could not load offers">Neither the COTALLY API nor the QIE RPC responded. Try again shortly, or check the status page.</Alert>;
  const { source, freshness, apiError } = q.data!;
  const rows = sortForDiscovery(q.data!.rows);
  const sym = tokenSymbol(viewChainId);
  return (
    <div className="space-y-8">
      <p className="flex items-start gap-2 t-meta" data-testid="offer-source">
        {source === "indexer" ? <Database className="mt-[0.2em] size-3.5 shrink-0" aria-hidden /> : <Link2 className="mt-[0.2em] size-3.5 shrink-0" aria-hidden />}
        <span>
        {source === "indexer"
          ? `Listings from the search index, updated ${freshness?.ageSeconds != null ? (freshness.ageSeconds < 90 ? `${freshness.ageSeconds} s` : `${Math.round(freshness.ageSeconds / 60)} min`) : "recently"} ago (block ${freshness?.lastIndexedBlock ?? "?"}). Each offer page reads its live terms from the contract.`
          : "Read directly from the QIE contract, live."}
        {apiError ? <> · {apiError}</> : null}
        </span>
      </p>
      {rows.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-foreground/20 px-6 py-14 text-center">
          <p className="font-display text-[2rem] leading-tight">No offers on {dep.label} yet.</p>
          <p className="mx-auto mt-3 max-w-md text-muted-foreground">COTALLY only lists real on-chain offers. There are no sample listings.</p>
          <Link href="/create" className="mt-6 inline-flex items-center gap-1.5 font-medium underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
            Create the first offer <ArrowRight className="size-4" />
          </Link>
        </div>
      ) : (
        <ul className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => {
            const pct = r.totalUnits != null ? Math.min(100, Math.round((r.totalUnits / r.maxUnits) * 100)) : null;
            const cat = r.productType && (PRODUCT_TYPES as readonly string[]).includes(r.productType) ? (r.productType as Category) : null;
            return (
              <li key={r.orderId}>
                <Link href={`/order?id=${viewChainId}:${r.orderId}`} className="group block h-full rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-4" data-testid={`offer-card-${r.orderId}`} onPointerMove={onSheen}>
                  <div className="media-frame aspect-[5/4] rounded-[6px] bg-[#141019]">
                    {cat ? (
                      <div className="media-inner h-full w-full"><OfferImage category={cat} alt="" /></div>
                    ) : (
                      // No verified description indexed: a typographic plate, never stand-in imagery.
                      <div className="media-inner relative flex h-full w-full items-end justify-between gap-4 bg-[radial-gradient(70%_60%_at_80%_10%,rgb(184_164_247/0.18),transparent_70%)] p-5 text-[#f7f5ef]">
                        {r.totalUnits != null ? <SeatRing funded={r.totalUnits} max={r.maxUnits} className="absolute right-6 top-6 size-[46%] max-h-36 max-w-36" /> : null}
                        <span className="font-display text-[5.5rem] leading-[0.8]">{r.orderId.padStart(2, "0")}</span>
                        <span className="pb-1 text-right font-mono text-[0.68rem] uppercase leading-relaxed tracking-[0.12em] text-[#f7f5ef]/55">No verified<br />description</span>
                      </div>
                    )}
                    <span className="absolute left-4 top-4 z-10 font-mono text-[0.7rem] uppercase tracking-[0.12em] text-white/80">No. {r.orderId.padStart(2, "0")}</span>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {r.status ? <StatusBadge status={r.status} /> : <Badge variant="muted">Status: open to check</Badge>}
                    {r.integrity === "VERIFIED" ? <Badge variant="outline">Description hash verified</Badge> : r.integrity === "NOT_CHECKED" ? null : <Badge variant="warning">Description unavailable</Badge>}
                  </div>
                  <h3 className="mt-3 line-clamp-2 font-display text-[1.75rem] leading-[1.08] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1">{r.title ?? `Order #${r.orderId}`}</h3>
                  {r.offerHash ? <MerchantName offerHash={r.offerHash} /> : null}
                  <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
                    <span className="t-meta">Deposit</span>
                    <span className="font-display text-[1.6rem] leading-none tabular">{formatTokenAmount(r.baseUnitPrice)}</span>
                    <span className="t-meta">{sym} per unit</span>
                  </p>
                  <CardPriceNote id={r.orderId} line={cardPriceLine(r.status, r.baseUnitPrice, r.tiers, r.totalUnits)} />
                  {pct != null ? (
                    <div className="mt-4">
                      <div className="relative h-[3px] bg-border" role="progressbar" aria-valuenow={r.totalUnits!} aria-valuemin={0} aria-valuemax={r.maxUnits} aria-label="Units funded">
                        <div className="absolute inset-y-0 left-0 bg-foreground transition-[width] duration-700 ease-[cubic-bezier(0.65,0,0.35,1)]" style={{ width: `${pct}%` }} />
                        <span aria-hidden className="absolute -top-[5px] h-[13px] w-px bg-foreground/50" style={{ left: `${Math.min(100, (r.minUnits / r.maxUnits) * 100)}%` }} />
                      </div>
                      <p className="mt-2.5 flex justify-between gap-3 t-meta tabular">
                        <span><strong>{r.totalUnits}</strong> / {r.maxUnits} units · minimum {r.minUnits}</span>
                      </p>
                    </div>
                  ) : null}
                  <p className="mt-2 t-meta">{fundingLine(r.status, r.fundingDeadline, r.totalUnits != null && r.totalUnits >= r.maxUnits)}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export { priceAtUnits, STATUS_KEYS };
