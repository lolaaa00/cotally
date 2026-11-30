"use client";
import { useState } from "react";
import { analyseEconomics, formatTokenAmount, parseTokenAmount, recommendSchedule, type Correction, type EconomicsIssue, type MerchantCosts, type OfferSchedule, type QuantityPoint } from "@cotally/shared";
import { cn, unitCount } from "@/lib/utils";
import { Input, Label } from "../ui/input";
import { Button } from "../ui/button";

const fmt = (v: bigint) => formatTokenAmount(v, 6, { minFraction: 0 });

function parseCost(s: string): bigint | null {
  if (s.trim() === "") return 0n;
  try { return parseTokenAmount(s); } catch { return null; }
}

function issueText(i: EconomicsIssue, sym: string, label: string): string {
  switch (i.kind) {
    case "cliff":
      return `When unit ${i.units} is funded your estimated ${label} falls from ${fmt(i.profitBefore)} to ${fmt(i.profitAfter)} ${sym}. The new discount applies to every unit already sold, and costs more than the extra sale brings in.`;
    case "loss":
      return `${i.fromUnits === i.toUnits ? `At ${i.fromUnits} units` : `From ${i.fromUnits} to ${i.toUnits} units`} the order would clear below your profit floor (worst: ${fmt(i.worstProfit)} ${sym}).`;
    case "capacity":
      return `The order can sell ${i.maxUnits} units but you said you can deliver ${i.capacity}.`;
    case "below-cost":
      return `Tier ${i.tierIndex + 1} sells at ${fmt(i.price)} ${sym}, at or below what one unit costs you.`;
  }
}

function correctionText(c: Correction, sym: string): string {
  switch (c.kind) {
    case "tier-price": return `Tier at ${c.threshold} units: ${fmt(c.from)} → ${fmt(c.to)} ${sym}`;
    case "raise-min": return `Minimum to succeed: ${c.from} → ${unitCount(c.to)}`;
    case "lower-max": return `Maximum units: ${c.from} → ${c.to} (your capacity)`;
    case "drop-tier": return `Remove the ${c.threshold}-unit tier at ${fmt(c.price)} ${sym} (${c.reason})`;
  }
}

/** Profit across every successful quantity. Width stretches; markers are positioned in HTML so they stay round. */
function ProfitChart({ current, proposed, floor, cliffs }: { current: QuantityPoint[]; proposed?: QuantityPoint[]; floor: bigint; cliffs: number[] }) {
  const all = [...current, ...(proposed ?? [])];
  const lo = Math.min(...all.map((p) => p.units));
  const hi = Math.max(...all.map((p) => p.units));
  let yMin = floor < 0n ? floor : 0n;
  let yMax = floor;
  for (const p of all) { if (p.profit < yMin) yMin = p.profit; if (p.profit > yMax) yMax = p.profit; }
  if (yMax === yMin) yMax = yMin + 1n;
  const W = 1000, H = 200;
  const x = (u: number) => (hi === lo ? W / 2 : ((u - lo) / (hi - lo)) * W);
  const y = (v: bigint) => H - Number(((v - yMin) * 10_000n) / (yMax - yMin)) / 10_000 * H;
  const path = (pts: QuantityPoint[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.units).toFixed(1)},${y(p.profit).toFixed(1)}`).join("");
  const byUnits = new Map(current.map((p) => [p.units, p]));
  return (
    <div>
      <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-44 w-full overflow-visible" aria-hidden>
        <rect x={0} y={y(floor)} width={W} height={Math.max(0, H - y(floor))} className="fill-danger-bg" />
        <line x1={0} x2={W} y1={y(floor)} y2={y(floor)} className="stroke-danger" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        {proposed ? <path d={path(proposed)} fill="none" className="stroke-success" strokeWidth={2.5} vectorEffect="non-scaling-stroke" /> : null}
        <path d={path(current)} fill="none" className={proposed ? "stroke-foreground/50" : "stroke-primary"} strokeWidth={2} strokeDasharray={proposed ? "6 4" : undefined} vectorEffect="non-scaling-stroke" />
      </svg>
      {cliffs.map((u) => {
        const p = byUnits.get(u);
        if (!p) return null;
        return <span key={u} className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-danger ring-2 ring-card" style={{ left: `${(x(u) / W) * 100}%`, top: `${(y(p.profit) / H) * 100}%` }} />;
      })}
      </div>
      <div className="mt-1 flex justify-between text-[0.8125rem] text-muted-foreground tabular"><span>{lo} units</span><span>{hi} units</span></div>
    </div>
  );
}

export function EconomicsPanel({ schedule, symbol, onApply }: { schedule: OfferSchedule | null; symbol: string; onApply: (s: OfferSchedule) => void }) {
  const [fixed, setFixed] = useState("");
  const [variable, setVariable] = useState("");
  const [floorText, setFloorText] = useState("");
  const [capacityText, setCapacityText] = useState("");
  const [applied, setApplied] = useState(false);

  const fixedCost = parseCost(fixed);
  const variableCostPerUnit = parseCost(variable);
  const minProfit = parseCost(floorText);
  const capacity = capacityText.trim() === "" ? undefined : /^\d{1,5}$/.test(capacityText.trim()) && Number(capacityText) >= 1 ? Number(capacityText) : null;
  const inputsOk = fixedCost !== null && variableCostPerUnit !== null && minProfit !== null && capacity !== null;
  const hasCosts = inputsOk && (fixedCost! > 0n || variableCostPerUnit! > 0n || minProfit! > 0n);

  if (!schedule) return null;
  const costs: MerchantCosts | null = inputsOk ? { fixedCost: fixedCost!, variableCostPerUnit: variableCostPerUnit!, minProfit: minProfit!, ...(capacity !== undefined ? { capacity } : {}) } : null;
  const report = costs ? analyseEconomics(schedule, costs) : null;
  const rec = costs && report && !report.viable ? recommendSchedule(schedule, costs) : null;
  const label = hasCosts ? "profit" : "revenue";

  const costField = (id: string, text: string, value: string, set: (s: string) => void, hint: string, bad: boolean) => (
    <div className="space-y-1">
      <Label htmlFor={id}>{text}</Label>
      <Input id={id} inputMode="decimal" value={value} onChange={(e) => { set(e.target.value); setApplied(false); }} placeholder="0" aria-invalid={bad} data-testid={id} />
      <p className={cn("text-[0.8125rem]", bad ? "text-danger" : "text-muted-foreground")}>{bad ? "Enter an amount with at most 6 decimals" : hint}</p>
    </div>
  );

  return (
    <section aria-labelledby="eco-title" className="space-y-5 rounded-[18px] border border-border bg-muted/40 p-5 sm:p-7" data-testid="economics">
      <div className="space-y-1">
        <h3 id="eco-title" className="font-display text-[1.9rem] leading-tight">Will this schedule pay?</h3>
        <p className="text-sm text-muted-foreground">
          Every discount applies to <em>all</em> units, including ones already sold. COTALLY checks every quantity from your minimum to your maximum for points where one more buyer makes you worse off.
          The figures below are your private estimates: they stay in this browser, are never published and are not enforced by the contract.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {costField("eco-fixed", "Fixed costs", fixed, setFixed, `${symbol}: venue, setup`, fixedCost === null)}
        {costField("eco-variable", "Cost per unit", variable, setVariable, `${symbol} to deliver one`, variableCostPerUnit === null)}
        {costField("eco-floor", "Profit floor", floorText, setFloorText, `Least ${symbol} you'll accept`, minProfit === null)}
        <div className="space-y-1">
          <Label htmlFor="eco-capacity">Capacity (units)</Label>
          <Input id="eco-capacity" inputMode="numeric" value={capacityText} onChange={(e) => { setCapacityText(e.target.value); setApplied(false); }} placeholder="No limit" aria-invalid={capacity === null} data-testid="eco-capacity" />
          <p className={cn("text-[0.8125rem]", capacity === null ? "text-danger" : "text-muted-foreground")}>{capacity === null ? "Whole number, at least 1" : "Most you can deliver"}</p>
        </div>
      </div>

      {report ? (
        <>
          <ProfitChart current={report.points} proposed={rec?.schedule && rec.report.points.length ? rec.report.points : undefined} floor={costs!.minProfit} cliffs={report.issues.flatMap((i) => (i.kind === "cliff" ? [i.units] : []))} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem] text-muted-foreground">
            <span><span className={cn("mr-1 inline-block h-0.5 w-4 align-middle", rec ? "bg-foreground/50" : "bg-primary")} />Your schedule ({label})</span>
            {rec ? <span><span className="mr-1 inline-block h-0.5 w-4 bg-success align-middle" />Corrected</span> : null}
            <span><span className="mr-1 inline-block size-2 rounded-full bg-danger align-middle" />Cliff</span>
            <span><span className="mr-1 inline-block h-2 w-4 bg-danger-bg align-middle" />Below floor</span>
          </p>

          {report.viable ? (
            <p className="rounded-[12px] bg-success-bg p-4 text-sm text-success" role="status" data-testid="eco-verdict">
              {applied ? "Correction applied. " : ""}No cliffs{hasCosts ? " and no quantity below your profit floor" : ""} across all {report.points.length} possible outcomes. Lowest estimated {label}: {fmt(report.worstProfit.profit)} {symbol} at {report.worstProfit.units} units.
            </p>
          ) : (
            <div className="space-y-3" role="status" data-testid="eco-verdict">
              <p className="text-sm font-medium text-danger">{report.issues.length} problem{report.issues.length === 1 ? "" : "s"} found</p>
              <ul className="space-y-1.5 text-sm">
                {report.issues.map((i, k) => <li key={k} className="border-l-2 border-danger pl-3" data-testid="eco-issue">{issueText(i, symbol, label)}</li>)}
              </ul>
              {rec ? (
                rec.feasible ? (
                  <div className="space-y-2 rounded-[12px] bg-card p-4">
                    <p className="text-sm font-medium">Smallest correction that removes every problem</p>
                    <ul className="space-y-1 text-sm tabular" data-testid="eco-corrections">{rec.corrections.map((c, k) => <li key={k}>{correctionText(c, symbol)}</li>)}</ul>
                    <p className="text-xs text-muted-foreground">Your deposit price is never changed and no discount is made deeper. Lowest estimated {label} after correction: {fmt(rec.report.worstProfit.profit)} {symbol}.</p>
                    <Button type="button" size="sm" onClick={() => { onApply(rec.schedule); setApplied(true); }} data-testid="eco-apply">Apply correction</Button>
                  </div>
                ) : (
                  <p className="rounded-md bg-warning-bg p-3 text-sm" data-testid="eco-infeasible">{rec.reason ?? "No schedule with discounts satisfies these figures. Raise the deposit price or lower the profit floor."}</p>
                )
              ) : null}
              <p className="text-xs text-muted-foreground">You can still publish this schedule. COTALLY only warns; the contract settles whatever terms you sign.</p>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
