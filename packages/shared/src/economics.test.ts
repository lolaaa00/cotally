import { describe, it, expect } from "vitest";
import { analyseEconomics, recommendSchedule, profitAt, validateOfferTerms, type MerchantCosts, type OfferSchedule } from "./index.js";

const U = 1_000_000n; // 1 QUSDC in base units
const zero: MerchantCosts = { fixedCost: 0n, variableCostPerUnit: 0n, minProfit: 0n };

function validForContract(s: OfferSchedule) {
  const now = 1_700_000_000;
  return validateOfferTerms({ ...s, fundingDeadline: now + 3600, acceptanceDeadline: now + 7200, nowSeconds: now });
}

describe("analyseEconomics", () => {
  it("finds the revenue cliff in the wizard's default schedule (9 units earn 810, 10 earn 800)", () => {
    const s: OfferSchedule = { baseUnitPrice: 100n * U, minUnits: 3, maxUnits: 20, tiers: [{ thresholdUnits: 5, pricePerUnit: 90n * U }, { thresholdUnits: 10, pricePerUnit: 80n * U }] };
    const r = analyseEconomics(s, zero);
    expect(r.points).toHaveLength(18);
    expect(r.issues).toEqual([{ kind: "cliff", units: 10, tierIndex: 1, profitBefore: 810n * U, profitAfter: 800n * U }]);
    expect(r.viable).toBe(false);
  });

  it("flags loss-making ranges, cost-below-price tiers and capacity", () => {
    const s: OfferSchedule = { baseUnitPrice: 50n * U, minUnits: 2, maxUnits: 30, tiers: [{ thresholdUnits: 10, pricePerUnit: 45n * U }, { thresholdUnits: 20, pricePerUnit: 19n * U }] };
    const c: MerchantCosts = { fixedCost: 200n * U, variableCostPerUnit: 20n * U, minProfit: 0n, capacity: 25 };
    const r = analyseEconomics(s, c);
    const kinds = r.issues.map((i) => i.kind);
    expect(kinds).toContain("loss");
    expect(kinds).toContain("below-cost");
    expect(kinds).toContain("capacity");
    const loss = r.issues.find((i) => i.kind === "loss");
    expect(loss).toMatchObject({ fromUnits: 2, toUnits: 6 }); // 7·30 = 210 ≥ 200
  });
});

describe("recommendSchedule", () => {
  it("raises the cliff tier by the smallest amount that keeps revenue from falling", () => {
    const s: OfferSchedule = { baseUnitPrice: 100n * U, minUnits: 3, maxUnits: 20, tiers: [{ thresholdUnits: 5, pricePerUnit: 90n * U }, { thresholdUnits: 10, pricePerUnit: 80n * U }] };
    const rec = recommendSchedule(s, zero);
    expect(rec.feasible).toBe(true);
    expect(rec.corrections).toEqual([{ kind: "tier-price", tierIndex: 1, threshold: 10, from: 80n * U, to: 81n * U }]);
    expect(profitAt(rec.schedule, zero, 10).revenue).toBe(810n * U);
    expect(rec.report.issues).toEqual([]);
  });

  it("raises the minimum when the deposit price cannot cover fixed costs at the minimum", () => {
    const s: OfferSchedule = { baseUnitPrice: 40n * U, minUnits: 2, maxUnits: 40, tiers: [{ thresholdUnits: 20, pricePerUnit: 38n * U }] };
    const c: MerchantCosts = { fixedCost: 300n * U, variableCostPerUnit: 10n * U, minProfit: 60n * U };
    const rec = recommendSchedule(s, c);
    expect(rec.corrections[0]).toEqual({ kind: "raise-min", from: 2, to: 12 }); // 12·30 = 360
    expect(rec.feasible).toBe(true);
  });

  it("drops a tier that can never be offered without profit falling", () => {
    const s: OfferSchedule = { baseUnitPrice: 10n * U, minUnits: 1, maxUnits: 100, tiers: [{ thresholdUnits: 100, pricePerUnit: 5n * U }] };
    const rec = recommendSchedule(s, { fixedCost: 0n, variableCostPerUnit: 9_999_999n, minProfit: 0n });
    // ceil((99·10 + 9.999999)/100) = 9.999999.99 → 10.000000 ≥ previous price
    expect(rec.corrections[0]).toMatchObject({ kind: "drop-tier", threshold: 100 });
    expect(rec.feasible).toBe(false);
  });

  it("reports infeasible when the deposit price does not cover a unit", () => {
    const rec = recommendSchedule({ baseUnitPrice: 5n * U, minUnits: 1, maxUnits: 10, tiers: [{ thresholdUnits: 5, pricePerUnit: 4n * U }] }, { fixedCost: 0n, variableCostPerUnit: 5n * U, minProfit: 0n });
    expect(rec.feasible).toBe(false);
    expect(rec.reason).toMatch(/does not cover/);
  });

  it("lowers maximum to capacity and drops tiers beyond it", () => {
    const s: OfferSchedule = { baseUnitPrice: 100n * U, minUnits: 1, maxUnits: 50, tiers: [{ thresholdUnits: 10, pricePerUnit: 95n * U }, { thresholdUnits: 40, pricePerUnit: 94n * U }] };
    const rec = recommendSchedule(s, { ...zero, capacity: 30 });
    expect(rec.schedule.maxUnits).toBe(30);
    expect(rec.corrections.map((c) => c.kind)).toEqual(["lower-max", "drop-tier"]);
    expect(rec.feasible).toBe(true);
  });

  it("property: every feasible recommendation is contract-valid, cliff-free and above the floor at every quantity", () => {
    let seed = 0x2545f491;
    const rnd = (n: number) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return Math.abs(seed) % n; };
    let feasibleCount = 0;
    for (let iter = 0; iter < 400; iter++) {
      const base = BigInt(1 + rnd(500)) * U + BigInt(rnd(1_000_000));
      const maxUnits = 1 + rnd(400);
      const minUnits = 1 + rnd(maxUnits);
      const nt = 1 + rnd(8);
      const ths = [...new Set(Array.from({ length: nt }, () => minUnits + rnd(maxUnits - minUnits + 1)))].sort((a, b) => a - b);
      let p = base;
      const tiers = ths.map((t) => { p = p - 1n - BigInt(rnd(Number(p / 4n > 1n ? p / 4n : 1n))); return { thresholdUnits: t, pricePerUnit: p > 0n ? p : 1n }; });
      if (tiers.some((t, i) => t.pricePerUnit >= (i ? tiers[i - 1]!.pricePerUnit : base))) continue;
      const c: MerchantCosts = { fixedCost: BigInt(rnd(2000)) * U, variableCostPerUnit: (base * BigInt(rnd(90))) / 100n, minProfit: BigInt(rnd(300)) * U, capacity: rnd(3) ? undefined : 1 + rnd(400) };
      const rec = recommendSchedule({ baseUnitPrice: base, minUnits, maxUnits, tiers }, c);
      if (!rec.feasible) continue;
      feasibleCount++;
      expect(validForContract(rec.schedule)).toEqual([]);
      expect(rec.schedule.baseUnitPrice).toBe(base);
      const pts = rec.report.points;
      for (let k = 0; k < pts.length; k++) {
        expect(pts[k]!.profit >= c.minProfit).toBe(true);
        if (k) expect(pts[k]!.profit >= pts[k - 1]!.profit).toBe(true);
      }
      // Never raises a price above what the merchant proposed for the base, never lowers a tier price.
      rec.schedule.tiers.forEach((t) => {
        const orig = tiers.find((o) => o.thresholdUnits === t.thresholdUnits)!;
        expect(t.pricePerUnit >= orig.pricePerUnit).toBe(true);
      });
    }
    expect(feasibleCount).toBeGreaterThan(50);
  }, 30_000); // up to 400 schedules × 400 quantities; well under 1 s normally, but CI and busy machines can be slow
});
