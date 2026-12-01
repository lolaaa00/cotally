import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { StatusKey } from "@cotally/shared";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function shortAddress(a?: string | null, chars = 4): string {
  if (!a) return "Not set";
  return `${a.slice(0, 2 + chars)}…${a.slice(-chars)}`;
}

export function formatDateTime(unixSeconds: number | bigint): { local: string; utc: string } {
  const d = new Date(Number(unixSeconds) * 1000);
  return {
    local: d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
    utc: d.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC"),
  };
}

/**
 * What happens if the order fails, for the checkout. With a minimum of one unit the minimum is met as soon as
 * anyone joins, so only the acceptance deadline can make the order fail.
 */
export function failureOutcomeText(minUnits: number, fundingLocal: string, acceptanceLocal: string): string {
  const refund = "the order fails and you can claim back your full deposit.";
  if (minUnits <= 1) return `If the merchant has not accepted by ${acceptanceLocal}, ${refund}`;
  return `If fewer than ${unitCount(minUnits)} are funded by ${fundingLocal}, or the merchant has not accepted by ${acceptanceLocal}, ${refund}`;
}

/** The lowest price an order's committed schedule can reach (the deposit price if there are no tiers). */
export function lowestPrice(baseUnitPrice: bigint, tiers: readonly { pricePerUnit: bigint | string }[] | null | undefined): bigint {
  let low = baseUnitPrice;
  for (const t of tiers ?? []) {
    const p = BigInt(t.pricePerUnit);
    if (p < low) low = p;
  }
  return low;
}

/** Statuses in which no buyer pays any price: every deposit is refundable, or nothing was ever deposited. */
export function isUncharged(status: StatusKey | null | undefined): boolean {
  return status === "FAILED_MINIMUM" || status === "FAILED_ACCEPTANCE" || status === "CANCELLED";
}

/** Label for the tier row the funded quantity falls in, by order status. */
export function activeTierLabel(status: StatusKey, priceIsFinal: boolean): string | null {
  if (priceIsFinal || status === "ACCEPTED") return "← final";
  if (status === "OPEN") return "← current (provisional)";
  if (status === "AWAITING_ACCEPTANCE") return "← applies if the merchant accepts";
  if (status === "FAILED_MINIMUM" || status === "FAILED_ACCEPTANCE") return "← where funding closed (not charged)";
  return null;
}

/** Room left under the contract's global liability cap, and how much of the cap is in use (0 to 100). */
export function capacityRoom(liabilities: bigint, cap: bigint): { room: bigint; usedPct: number } {
  if (cap <= 0n) return { room: 0n, usedPct: 100 };
  const room = cap > liabilities ? cap - liabilities : 0n;
  const usedPct = liabilities >= cap ? 100 : Number((liabilities * 10_000n) / cap) / 100;
  return { room, usedPct };
}

/**
 * Discovery order for offers: ones a buyer can still join first, then those awaiting the merchant, then
 * settled, failed and cancelled ones. Within a group, newest (highest order ID) first. Unknown status is
 * treated as joinable, since the offer page re-reads it from the contract.
 */
export function discoveryRank(status: StatusKey | null | undefined): number {
  switch (status ?? "OPEN") {
    case "OPEN": return 0;
    case "AWAITING_ACCEPTANCE": return 1;
    case "ACCEPTED": return 2;
    case "FAILED_MINIMUM":
    case "FAILED_ACCEPTANCE": return 3;
    default: return 4;
  }
}
export function sortForDiscovery<T extends { status: StatusKey | null; orderId: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => discoveryRank(a.status) - discoveryRank(b.status) || Number(BigInt(b.orderId) - BigInt(a.orderId)));
}

export function relativeTime(unixSeconds: number | bigint, nowMs = Date.now()): string {
  const diff = Number(unixSeconds) * 1000 - nowMs;
  const abs = Math.abs(diff);
  const units: [number, string][] = [[86_400_000, "day"], [3_600_000, "hour"], [60_000, "minute"], [1000, "second"]];
  for (const [ms, name] of units) {
    if (abs >= ms || name === "second") {
      const n = Math.floor(abs / ms);
      const label = `${n} ${name}${n === 1 ? "" : "s"}`;
      return diff >= 0 ? `in ${label}` : `${label} ago`;
    }
  }
  return "now";
}

/** "1 unit", "3 units". */
export function unitCount(n: number | bigint): string {
  return `${n} unit${Number(n) === 1 ? "" : "s"}`;
}
