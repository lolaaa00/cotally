import { formatTokenAmount, priceAtUnits, type PriceTier } from "@cotally/shared";
import { cn } from "@/lib/utils";

type Props = {
  baseUnitPrice: bigint;
  tiers: readonly PriceTier[];
  minUnits: number;
  maxUnits: number;
  /** Units already funded on-chain. */
  funded: number;
  /** Units the viewer is about to add (checkout preview). */
  preview?: number;
  symbol: string;
  final?: boolean;
  /** Funding has closed: no more units can join, so never suggest that more units would lower the price. */
  closed?: boolean;
  /** The order failed or was cancelled: nobody pays any price, so never describe one as the current price. */
  uncharged?: boolean;
  className?: string;
};

/**
 * The collective price, drawn as bands: each band is a range of total funded units at one uniform price.
 * Band width is proportional to the units it spans, so how far the group is from the next price is visible.
 */
export function PriceLadder({ baseUnitPrice, tiers, minUnits, maxUnits, funded, preview = 0, symbol, final, closed, uncharged, className }: Props) {
  const max = Math.max(1, maxUnits);
  const bands = [{ from: 1, price: baseUnitPrice }, ...tiers.map((t) => ({ from: t.thresholdUnits, price: t.pricePerUnit }))]
    .map((b, i, all) => ({ ...b, to: (all[i + 1]?.from ?? max + 1) - 1 }))
    .filter((b) => b.to >= b.from);
  const after = Math.min(max, funded + preview);
  const current = priceAtUnits(baseUnitPrice, tiers, funded);
  const withYou = priceAtUnits(baseUnitPrice, tiers, after);
  const pct = (u: number) => `${(u / max) * 100}%`;
  const lowest = bands.at(-1)!.price;
  const next = tiers.find((t) => t.thresholdUnits > after);
  const summary = uncharged
    ? `${funded} of ${max} units funded. The order did not complete, so no price is charged and every deposit is refundable.`
    : `${funded} of ${max} units funded. Price now ${formatTokenAmount(current)} ${symbol} per unit${preview ? `, ${formatTokenAmount(withYou)} with your ${preview}` : ""}. Lowest possible ${formatTokenAmount(lowest)}.`;

  return (
    <figure className={cn("space-y-3", className)} data-testid="price-ladder">
      <figcaption className="sr-only">{summary}</figcaption>
      <div aria-hidden className="relative pt-7">
        <div className="absolute inset-x-0 top-0 flex h-6">
          {bands.map((b) => {
            const active = funded >= b.from && funded <= b.to;
            return (
              <span key={active ? `on-${b.from}` : b.from} className={cn("truncate pl-1.5 text-[0.8125rem] tabular transition-colors duration-500", active ? "step-lock font-semibold text-foreground" : "text-muted-foreground")} style={{ width: pct(b.to - b.from + 1) }}>
                {formatTokenAmount(b.price, 6, { minFraction: 0 })}
              </span>
            );
          })}
        </div>
        <div className="flex h-12 overflow-hidden rounded-[10px] border border-foreground/15">
          {bands.map((b, i) => {
            const active = funded >= b.from && funded <= b.to;
            return <div key={b.from} className={cn("border-foreground/15 transition-colors duration-500", i && "border-l", active ? "bg-accent" : "bg-card")} style={{ width: pct(b.to - b.from + 1) }} />;
          })}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-7 overflow-hidden rounded-[10px]">
          <div className="absolute inset-y-0 left-0 bg-[#5b3fd0] transition-[width] duration-700 ease-[cubic-bezier(0.65,0,0.35,1)] dark:bg-[#b8a4f7]" style={{ width: pct(funded) }} />
          {preview ? (
            <div
              className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,#1b1622_0_3px,transparent_3px_7px)] shadow-[inset_0_0_0_1.5px_#1b1622] transition-[left,width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-[repeating-linear-gradient(135deg,#d8f36a_0_3px,transparent_3px_7px)] dark:shadow-[inset_0_0_0_1.5px_#d8f36a]"
              style={{ left: pct(funded), width: pct(after - funded) }}
            />
          ) : null}
        </div>
        <div className="absolute bottom-0 top-5 w-px bg-foreground" style={{ left: pct(minUnits) }}>
          <span className="absolute -bottom-5 -translate-x-1/2 whitespace-nowrap font-mono text-[0.68rem] uppercase tracking-[0.1em] text-muted-foreground">min {minUnits}</span>
        </div>
      </div>
      <div className="flex items-baseline justify-between pt-3 text-xs text-muted-foreground tabular">
        <span>0</span>
        <span>{max} units</span>
      </div>
      <p className="text-[0.95rem] leading-snug" aria-hidden>
        {final ? (
          <>Final price <strong className="tabular">{formatTokenAmount(current)} {symbol}</strong> for every unit.</>
        ) : closed ? (
          <>Funding has closed at <strong className="tabular">{funded}</strong> unit{funded === 1 ? "" : "s"}.</>
        ) : next ? (
          <>
            <strong className="tabular">{next.thresholdUnits - after}</strong> more unit{next.thresholdUnits - after === 1 ? "" : "s"} {preview ? "after yours " : ""}
            lowers everyone&apos;s price to <strong className="tabular">{formatTokenAmount(next.pricePerUnit)} {symbol}</strong>.
          </>
        ) : (
          <>The group has reached the lowest price, <strong className="tabular">{formatTokenAmount(lowest)} {symbol}</strong>.</>
        )}
      </p>
    </figure>
  );
}
