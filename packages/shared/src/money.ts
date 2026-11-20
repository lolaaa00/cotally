/**
 * Integer-safe token amount handling. All arithmetic is bigint in token base units; strings are only
 * produced for display. Never use JS numbers for token amounts.
 */
export const QUSDC_DECIMALS = 6;

export class AmountError extends Error {}

/** Parse a user-entered decimal string ("12.5", "1,000.25") into base units. Strict: rejects excess precision. */
export function parseTokenAmount(input: string, decimals = QUSDC_DECIMALS): bigint {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) throw new AmountError("Enter a positive decimal number");
  const [whole = "0", frac = ""] = s.split(".");
  if (frac.length > decimals) throw new AmountError(`At most ${decimals} decimal places`);
  const value = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
  return value;
}

/** Exact decimal rendering with thousands separators; trailing zeros trimmed to `minFraction`. */
export function formatTokenAmount(amount: bigint, decimals = QUSDC_DECIMALS, opts: { minFraction?: number; group?: boolean } = {}): string {
  const { minFraction = 2, group = true } = opts;
  const neg = amount < 0n;
  const abs = neg ? -amount : amount;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  let frac = (abs % base).toString().padStart(decimals, "0");
  frac = frac.replace(/0+$/, "");
  if (frac.length < minFraction) frac = frac.padEnd(Math.min(minFraction, decimals), "0");
  const wholeStr = group ? whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") : whole.toString();
  return `${neg ? "-" : ""}${wholeStr}${frac ? `.${frac}` : ""}`;
}

export function formatQusdc(amount: bigint, symbol = "QUSDC"): string {
  return `${formatTokenAmount(amount)} ${symbol}`;
}
