/**
 * Merchant economics check for quantity-tier offers. Pure, deterministic, bigint-only.
 *
 * Under uniform clearing prices a tier discount applies retroactively to every unit already sold, so one
 * more buyer can reduce the merchant's total profit (an "economic cliff"). This module evaluates every
 * reachable successful quantity, reports cliffs and loss-making quantities against merchant-declared
 * cost estimates, and proposes the smallest price corrections that remove them.
 *
 * These are ESTIMATES from numbers the merchant types in. They never leave the browser, are not
 * published on-chain and are not enforced by the contract. The contract settles exactly
 * clearingPrice × totalUnits to the merchant whatever these figures say.
 */
import { LIMITS, priceAtUnits, type PriceTier } from "./pricing.js";

export type MerchantCosts = {
  /** Costs incurred once if the order succeeds (venue, setup, tooling), in token base units. */
  fixedCost: bigint;
  /** Cost of fulfilling one unit, in token base units. */
  variableCostPerUnit: bigint;
  /** Smallest acceptable profit for the whole order, in token base units. 0 = break even. */
  minProfit: bigint;
  /** Units the merchant can actually deliver. Optional; when set, maxUnits above it is flagged. */
  capacity?: number;
};

export type OfferSchedule = {
  baseUnitPrice: bigint;
  minUnits: number;
  maxUnits: number;
  tiers: PriceTier[];
};

export type QuantityPoint = { units: number; price: bigint; revenue: bigint; profit: bigint };

export type EconomicsIssue =
  | { kind: "cliff"; units: number; tierIndex: number; profitBefore: bigint; profitAfter: bigint }
  | { kind: "loss"; fromUnits: number; toUnits: number; worstProfit: bigint }
  | { kind: "capacity"; maxUnits: number; capacity: number }
  | { kind: "below-cost"; tierIndex: number; price: bigint };

export type Correction =
  | { kind: "raise-min"; from: number; to: number }
  | { kind: "lower-max"; from: number; to: number }
  | { kind: "tier-price"; tierIndex: number; threshold: number; from: bigint; to: bigint }
  | { kind: "drop-tier"; tierIndex: number; threshold: number; price: bigint; reason: string };

export type EconomicsReport = {
  points: QuantityPoint[];
  issues: EconomicsIssue[];
  viable: boolean;
  worstProfit: QuantityPoint;
  bestProfit: QuantityPoint;
};

export type Recommendation = {
  schedule: OfferSchedule;
  corrections: Correction[];
  report: EconomicsReport;
  /** False when no discount schedule can satisfy the constraints (e.g. price never covers costs). */
  feasible: boolean;
  reason?: string;
};

const ceilDiv = (a: bigint, b: bigint) => (a <= 0n ? 0n : (a + b - 1n) / b);

export function profitAt(s: OfferSchedule, c: MerchantCosts, units: number): QuantityPoint {
  const price = priceAtUnits(s.baseUnitPrice, s.tiers, units);
  const revenue = price * BigInt(units);
  return { units, price, revenue, profit: revenue - c.fixedCost - c.variableCostPerUnit * BigInt(units) };
}

/** Evaluate every successful quantity from minUnits to maxUnits (at most 10,000 points). */
export function analyseEconomics(s: OfferSchedule, c: MerchantCosts): EconomicsReport {
  const points: QuantityPoint[] = [];
  const issues: EconomicsIssue[] = [];
  const lo = Math.max(1, s.minUnits);
  const hi = Math.min(s.maxUnits, LIMITS.MAX_UNITS);
  for (let q = lo; q <= hi; q++) points.push(profitAt(s, c, q));
  if (points.length === 0) {
    const p = profitAt(s, c, lo);
    return { points: [p], issues, viable: false, worstProfit: p, bestProfit: p };
  }

  s.tiers.forEach((t, i) => {
    if (t.pricePerUnit <= c.variableCostPerUnit) issues.push({ kind: "below-cost", tierIndex: i, price: t.pricePerUnit });
  });
  for (let k = 1; k < points.length; k++) {
    const prev = points[k - 1]!;
    const cur = points[k]!;
    if (cur.profit < prev.profit) {
      const tierIndex = s.tiers.findIndex((t) => t.thresholdUnits === cur.units);
      issues.push({ kind: "cliff", units: cur.units, tierIndex, profitBefore: prev.profit, profitAfter: cur.profit });
    }
  }
  let runFrom = -1;
  let runTo = -1;
  let runWorst = 0n;
  const closeRun = () => {
    if (runFrom >= 0) issues.push({ kind: "loss", fromUnits: runFrom, toUnits: runTo, worstProfit: runWorst });
    runFrom = -1;
  };
  for (const p of points) {
    if (p.profit < c.minProfit) {
      if (runFrom < 0) { runFrom = p.units; runWorst = p.profit; }
      runTo = p.units;
      if (p.profit < runWorst) runWorst = p.profit;
    } else closeRun();
  }
  closeRun();
  if (c.capacity !== undefined && s.maxUnits > c.capacity) issues.push({ kind: "capacity", maxUnits: s.maxUnits, capacity: c.capacity });

  let worst = points[0]!;
  let best = points[0]!;
  for (const p of points) {
    if (p.profit < worst.profit) worst = p;
    if (p.profit > best.profit) best = p;
  }
  return { points, issues, viable: issues.length === 0, worstProfit: worst, bestProfit: best };
}

/**
 * Smallest change to the merchant's schedule that removes every cliff and every quantity below the
 * profit floor, keeping the contract's rules (thresholds strictly increasing within [min, max], prices
 * strictly decreasing, at least one tier). Prices are only ever raised, never lowered, and the base
 * (deposit) price is never changed, so buyers never pay more up front than the merchant proposed.
 *
 * For a tier at threshold t replacing price P, profit must not fall when the t-th unit arrives:
 *   t·(p − v) ≥ (t − 1)·(P − v)  ⇔  p ≥ ((t − 1)·P + v) / t
 * and profit at t must reach the floor (profit grows within a tier while p > v):
 *   t·(p − v) − F ≥ minProfit     ⇔  p ≥ v + (F + minProfit) / t
 * Both are rounded up to the token's smallest unit. A tier whose required price is not below the price it
 * replaces cannot offer a discount there and is dropped.
 */
export function recommendSchedule(s: OfferSchedule, c: MerchantCosts): Recommendation {
  const corrections: Correction[] = [];
  const v = c.variableCostPerUnit;
  const need = c.fixedCost + c.minProfit;
  let maxUnits = s.maxUnits;
  if (c.capacity !== undefined && c.capacity >= 1 && maxUnits > c.capacity) {
    corrections.push({ kind: "lower-max", from: maxUnits, to: c.capacity });
    maxUnits = c.capacity;
  }

  const infeasible = (reason: string): Recommendation => {
    const schedule = { ...s, maxUnits };
    return { schedule, corrections, report: analyseEconomics(schedule, c), feasible: false, reason };
  };
  if (s.baseUnitPrice <= v) return infeasible("The deposit price does not cover the cost of one unit, so no quantity can be profitable.");

  // Base-price region: profit rises with each unit, so the floor binds at minUnits.
  let minUnits = s.minUnits;
  const minNeeded = Number(ceilDiv(need, s.baseUnitPrice - v));
  if (minNeeded > minUnits) {
    if (minNeeded > maxUnits) return infeasible(`At the deposit price you need at least ${minNeeded} units to cover costs and your profit floor, but the order can only reach ${maxUnits}.`);
    corrections.push({ kind: "raise-min", from: minUnits, to: minNeeded });
    minUnits = minNeeded;
  }

  const tiers: PriceTier[] = [];
  let prevPrice = s.baseUnitPrice;
  s.tiers.forEach((t, i) => {
    const th = t.thresholdUnits;
    if (th < minUnits || th > maxUnits) {
      corrections.push({ kind: "drop-tier", tierIndex: i, threshold: th, price: t.pricePerUnit, reason: th < minUnits ? "below the new minimum" : "above the new maximum" });
      return;
    }
    const T = BigInt(th);
    const noCliff = ceilDiv((T - 1n) * prevPrice + v, T);
    const floor = v + ceilDiv(need, T);
    let p = t.pricePerUnit;
    if (noCliff > p) p = noCliff;
    if (floor > p) p = floor;
    if (p >= prevPrice) {
      corrections.push({ kind: "drop-tier", tierIndex: i, threshold: th, price: t.pricePerUnit, reason: "no discount at this quantity keeps profit from falling" });
      return;
    }
    if (p !== t.pricePerUnit) corrections.push({ kind: "tier-price", tierIndex: i, threshold: th, from: t.pricePerUnit, to: p });
    tiers.push({ thresholdUnits: th, pricePerUnit: p });
    prevPrice = p;
  });

  const schedule: OfferSchedule = { baseUnitPrice: s.baseUnitPrice, minUnits, maxUnits, tiers };
  const report = analyseEconomics(schedule, c);
  if (tiers.length === 0) return { schedule, corrections, report, feasible: false, reason: "None of the proposed discounts can be offered without the merchant's profit falling. Try smaller discounts or later thresholds." };
  return { schedule, corrections, report, feasible: report.viable };
}
