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
  className?: string;
};

/**
 * The collective price, drawn as bands: each band is a range of total funded units at one uniform price.
 * Band width is proportional to the units it spans, so how far the group is from the next price is visible.
 */
export function PriceLadder({ baseUnitPrice, tiers, minUnits, maxUnits, funded, preview = 0, symbol, final, className }: Props) {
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
  const summary = `${funded} of ${max} units funded. Price now ${formatTokenAmount(current)} ${symbol} per unit${preview ? `, ${formatTokenAmount(withYou)} with your ${preview}` : ""}. Lowest possible ${formatTokenAmount(lowest)}.`;

  return (
    <figure className={cn("space-y-3", className)} data-testid="price-ladder">
      <figcaption className="sr-only">{summary}</figcaption>
      <div aria-hidden className="relative pt-7">
        <div className="absolute inset-x-0 top-0 flex h-6">
          {bands.map((b) => {
            const active = funded >= b.from && funded <= b.to;
            return (
              <span key={b.from} className={cn("truncate pl-1 text-xs tabular", active ? "font-semibold text-foreground" : "text-muted-foreground")} style={{ width: pct(b.to - b.from + 1) }}>
                {formatTokenAmount(b.price, 6, { minFraction: 0 })}
              </span>
            );
          })}
        </div>
        <div className="flex h-12 overflow-hidden rounded-md border border-foreground/15">
          {bands.map((b, i) => {
            const active = funded >= b.from && funded <= b.to;
            return <div key={b.from} className={cn("border-foreground/15", i && "border-l", active ? "bg-accent" : "bg-card")} style={{ width: pct(b.to - b.from + 1) }} />;
          })}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 top-7 overflow-hidden rounded-md">
          <div className="absolute inset-y-0 left-0 bg-primary/80 transition-[width] duration-500" style={{ width: pct(funded) }} />
          {preview ? (
            <div
              className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,var(--primary)_0_4px,transparent_4px_8px)] opacity-60 transition-[left,width] duration-300"
              style={{ left: pct(funded), width: pct(after - funded) }}
            />
          ) : null}
        </div>
        <div className="absolute bottom-0 top-5 w-px bg-foreground" style={{ left: pct(minUnits) }}>
          <span className="absolute -bottom-5 -translate-x-1/2 whitespace-nowrap text-[10px] uppercase tracking-wide text-muted-foreground">min {minUnits}</span>
        </div>
      </div>
      <div className="flex items-baseline justify-between pt-3 text-xs text-muted-foreground tabular">
        <span>0</span>
        <span>{max} units</span>
      </div>
      <p className="text-sm" aria-hidden>
        {final ? (
          <>Final price <strong className="tabular">{formatTokenAmount(current)} {symbol}</strong> for every unit.</>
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
