"use client";
import { useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { depositFor, formatTokenAmount, nextTier, priceAtUnits, rebateFor, type PriceTier } from "@cotally/shared";
import { useReveal } from "../use-reveal";

/*
 * The price staircase. Every figure comes from the shared pricing functions the live checkout uses;
 * this component only presents them. Example schedule, labelled on screen.
 */
const BASE = 5_000_000n;
const TIERS: PriceTier[] = [
  { thresholdUnits: 6, pricePerUnit: 4_500_000n },
  { thresholdUnits: 10, pricePerUnit: 4_100_000n },
  { thresholdUnits: 16, pricePerUnit: 3_800_000n },
];
const MAX = 20;
const FUNDED = 7;
const f2 = (v: bigint) => formatTokenAmount(v, 6, { minFraction: 2 });

export function PricingStaircase() {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  const [qty, setQty] = useState(2);
  const remaining = MAX - FUNDED;
  const total = FUNDED + qty;
  const price = priceAtUnits(BASE, TIERS, total);
  const deposit = depositFor(BASE, qty);
  const rebate = rebateFor(BASE, price, qty);
  const next = nextTier(TIERS, total);
  const bands = [{ from: 1, price: BASE }, ...TIERS.map((t) => ({ from: t.thresholdUnits, price: t.pricePerUnit }))].map((b, i, all) => ({ ...b, to: (all[i + 1]?.from ?? MAX + 1) - 1 }));
  const activeBand = bands.findIndex((b) => total >= b.from && total <= b.to);
  const minP = Number(TIERS.at(-1)!.pricePerUnit) * 0.86;
  const h = (p: bigint) => 18 + ((Number(p) - minP) / (Number(BASE) - minP)) * 82; // % height: higher step = higher price

  return (
    <section ref={root} id="pricing" className="tone-night relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-40 right-[-10%] h-[520px] w-[620px] rounded-full bg-[radial-gradient(closest-side,rgb(184_164_247/0.22),transparent)] blur-2xl" />
      <div className="relative mx-auto max-w-[1320px] px-5 py-20 sm:px-10 lg:py-28">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="flex items-center gap-4"><span className="draw h-px w-10 bg-[var(--citrus)]" /><span className="t-label text-[var(--citrus)]">03 · The collective price</span></div>
            <h2 className="t-h2 mt-6">
              <span className="line-mask"><span>Join with as many</span></span>
              <span className="line-mask" style={{ "--d": "120ms" } as React.CSSProperties}><span>as you need. <em>Watch</em></span></span>
              <span className="line-mask" style={{ "--d": "240ms" } as React.CSSProperties}><span>the price step down.</span></span>
            </h2>
            <p className="mt-6 text-[var(--fg-muted)]" data-reveal style={{ "--d": "300ms" } as React.CSSProperties}>
              You deposit the full price now. When funding closes, everyone pays the step the group reached and claims the difference back. If the group falls short, everyone claims a full refund.
            </p>
            <p className="t-label mt-8" data-reveal style={{ "--d": "380ms" } as React.CSSProperties}>Example schedule · {FUNDED} of {MAX} already joined</p>
          </div>

          <div className="lg:col-span-8" data-reveal style={{ "--d": "160ms" } as React.CSSProperties}>
            {/* Staircase */}
            <div className="relative h-[260px] sm:h-[320px]" role="img" aria-label={`Price steps: ${bands.map((b) => `${b.from}+ ${f2(b.price)}`).join(", ")}. With your ${qty}, the group reaches ${total} and pays ${f2(price)} each.`}>
              <div className="absolute inset-0 flex items-end gap-[3px]">
                {bands.map((b, i) => {
                  const width = ((b.to - b.from + 1) / MAX) * 100;
                  const isActive = i === activeBand;
                  const fundedIn = Math.max(0, Math.min(FUNDED, b.to) - b.from + 1);
                  const mineIn = Math.max(0, Math.min(total, b.to) - Math.max(FUNDED + 1, b.from) + 1);
                  return (
                    <div key={b.from} className="relative flex h-full flex-col justify-end" style={{ width: `${width}%` }}>
                      <div className={`mb-3 transition-colors duration-500 ${isActive ? "text-[var(--citrus)]" : "text-[var(--fg-muted)]"}`}>
                        <p className="t-label !text-inherit">{i === 0 ? "Deposit" : `${b.from}+`}</p>
                        <p className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl">{f2(b.price)}</p>
                      </div>
                      <div key={isActive ? `on-${total}` : "off"} className={`relative overflow-hidden rounded-t-[6px] border-t transition-[background-color,border-color] duration-500 ${isActive ? "step-lock border-[var(--citrus)] bg-[rgb(216_243_106/0.10)]" : "border-[var(--line)] bg-[rgb(247_245_239/0.03)]"}`} style={{ height: `${h(b.price)}%` }}>
                        {/* units already funded (solid) and yours (hatched), drawn as slots across the step */}
                        <div className="absolute inset-x-2 bottom-2 flex gap-[3px]">
                          {Array.from({ length: b.to - b.from + 1 }, (_, k) => {
                            const unit = b.from + k;
                            const state = unit <= FUNDED ? "funded" : unit <= total ? "mine" : "open";
                            return (
                              <span key={unit} className={`h-3 flex-1 rounded-[2px] transition-colors duration-300 ${state === "funded" ? "bg-[var(--lilac)]" : state === "mine" ? "bg-[repeating-linear-gradient(135deg,var(--citrus)_0_3px,transparent_3px_6px)] ring-1 ring-[var(--citrus)]" : "bg-[rgb(247_245_239/0.08)]"}`} />
                            );
                          })}
                        </div>
                        <span className="sr-only">{fundedIn} funded, {mineIn} yours</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="t-num mt-3 flex justify-between text-xs text-[var(--fg-muted)]"><span>1 unit</span><span className="flex items-center gap-4"><span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-[var(--lilac)]" />joined</span><span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] ring-1 ring-[var(--citrus)]" />you</span></span><span>{MAX} units</span></div>

            {/* Controls and exact figures */}
            <div className="mt-10 grid gap-8 border-t border-[var(--line)] pt-8 sm:grid-cols-[auto_1fr]">
              <div>
                <span className="t-label">Your units</span>
                <div className="mt-3 flex items-center gap-2">
                  <button className="btn btn-ghost !size-12 !justify-center !p-0" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="One fewer unit"><Minus className="size-4" /></button>
                  <span className="t-num w-14 text-center text-3xl" aria-live="polite">{qty}</span>
                  <button className="btn btn-ghost !size-12 !justify-center !p-0" onClick={() => setQty((q) => Math.min(remaining, q + 1))} disabled={qty >= remaining} aria-label="One more unit"><Plus className="size-4" /></button>
                </div>
                <p className="t-num mt-2 text-xs text-[var(--fg-muted)]">{remaining} available</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">
                <div><dt className="t-label">Deposit now</dt><dd className="t-num mt-2 text-2xl">{f2(deposit)}</dd></div>
                <div><dt className="t-label">Everyone pays</dt><dd className="mt-1 font-[family-name:var(--font-display)] text-4xl text-[var(--citrus)]"><span key={String(price)} className="value-in">{f2(price)}</span></dd></div>
                <div><dt className="t-label">Your rebate</dt><dd className="t-num mt-2 text-2xl"><span key={String(rebate)} className="value-in">{f2(rebate)}</span></dd></div>
                <div><dt className="t-label">Next step</dt><dd className="mt-2 text-sm leading-snug text-[var(--fg-muted)]">{next ? <><span className="t-num text-[var(--fg)]">{next.thresholdUnits - total}</span> more unit{next.thresholdUnits - total === 1 ? "" : "s"} → <span className="t-num text-[var(--fg)]">{f2(next.pricePerUnit)}</span></> : "Lowest price reached"}</dd></div>
              </dl>
            </div>
            <p className="mt-6 text-xs text-[var(--fg-muted)]">The price and rebate are provisional until funding closes and the merchant accepts. Figures are computed exactly in token base units; nothing here is a live balance.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
