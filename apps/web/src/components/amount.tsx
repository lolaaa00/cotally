import { formatTokenAmount } from "@cotally/shared";
import { cn } from "@/lib/utils";

/** Exact token amount. The title attribute exposes the raw base-unit integer so nothing is hidden by rounding. */
export function Amount({ value, symbol, className, decimals = 6 }: { value: bigint; symbol?: string; className?: string; decimals?: number }) {
  return (
    <span className={cn("tabular whitespace-nowrap", className)} title={`${value.toString()} base units`} data-base-units={value.toString()}>
      {formatTokenAmount(value, decimals)}
      {symbol ? <span className="ml-1 text-muted-foreground" data-symbol>{symbol}</span> : null}
    </span>
  );
}
