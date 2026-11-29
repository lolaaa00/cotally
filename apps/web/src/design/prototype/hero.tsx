"use client";
import { useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { formatTokenAmount, nextTier, priceAtUnits, type PriceTier } from "@cotally/shared";
import { CollectiveEngine } from "@/components/brand/collective-engine";
import { useReveal } from "../use-reveal";

// Illustrative schedule (clearly labelled on screen). Prices come from the shared pricing function.
const BASE = 5_000_000n;
const TIERS: PriceTier[] = [
  { thresholdUnits: 6, pricePerUnit: 4_500_000n },
  { thresholdUnits: 10, pricePerUnit: 4_100_000n },
];
const MAX = 10;
const f2 = (v: bigint) => formatTokenAmount(v, 6, { minFraction: 2 });

export function Hero() {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  const [units, setUnits] = useState(7);
  const price = priceAtUnits(BASE, TIERS, units);
  const tierIndex = TIERS.filter((t) => units >= t.thresholdUnits).length;
  const next = nextTier(TIERS, units);
  const saving = useMemo(() => Number(((BASE - price) * 10_000n) / BASE) / 100, [price]);

  return (
    <section ref={root} className="tone-night relative isolate overflow-hidden">
      {/* Stage */}
      <div className="relative h-[62svh] min-h-[380px] lg:absolute lg:inset-0 lg:h-auto">
        <CollectiveEngine units={units} maxUnits={MAX} tierIndex={tierIndex} framing="right" className="absolute inset-0" label={`Illustration: ${units} of ${MAX} buyers have joined`} />
        {/* Scrim so type stays legible over the lit set; a vignette, not a gradient blob. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,#120d17_0%,rgb(18_13_23/0.86)_32%,rgb(18_13_23/0)_62%)] lg:block" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#120d17] to-transparent" />
        <div aria-hidden className="grain pointer-events-none absolute inset-0" />
      </div>

      <div className="relative z-10 mx-auto flex max-w-[1320px] flex-col px-5 pb-10 sm:px-10 lg:min-h-[min(100svh,960px)] lg:justify-between lg:pb-12 lg:pt-14">
        <div className="flex items-center gap-4 pt-2 lg:pt-0">
          <span className="draw h-px w-10 bg-[var(--coral)]" />
          <span className="t-label text-[var(--coral)]">Collective commerce on QIE</span>
          <span className="t-label ml-auto hidden lg:inline">01 · The group</span>
        </div>

        <div className="mt-8 max-w-[44rem] lg:mt-0">
          <h1 className="t-display-xl">
            <span className="line-mask" style={{ "--d": "120ms" } as React.CSSProperties}><span>More together.</span></span>
            <span className="line-mask" style={{ "--d": "260ms" } as React.CSSProperties}><span><em className="text-[var(--citrus)]">Less</em> per person.</span></span>
          </h1>
          <p className="t-lead mt-8 max-w-[34rem]" data-reveal style={{ "--d": "520ms" } as React.CSSProperties}>
            Buyers commit together. Merchants publish prices that stay fair at every group size. One contract on QIE settles the same price for everyone, and refunds anyone if the group falls short.
          </p>
          <div className="mt-9 flex flex-wrap gap-3" data-reveal style={{ "--d": "640ms" } as React.CSSProperties}>
            <a className="btn btn-primary" href="#market">Explore offers <ArrowRight className="size-4" /></a>
            <a className="btn btn-ghost" href="#pricing">How the price works</a>
          </div>
        </div>

        {/* Instrument bar: the visitor drives the sculpture. */}
        <div className="mt-12 lg:mt-0" data-reveal style={{ "--d": "820ms" } as React.CSSProperties}>
          <div className="chrome-rule" />
          <div className="grid gap-6 pt-6 md:grid-cols-[1.2fr_auto_1fr] md:items-end md:gap-10">
            <label className="block">
              <span className="t-label">Buyers in the group · illustrative</span>
              <div className="mt-3 flex items-center gap-4">
                <input type="range" min={1} max={MAX} value={units} onChange={(e) => setUnits(Number(e.target.value))} className="instrument" aria-valuetext={`${units} of ${MAX} buyers`} />
                <span className="t-num w-16 text-right text-lg">{units}<span className="text-[var(--fg-muted)]">/{MAX}</span></span>
              </div>
              {/* Tier markers sit at their true positions on the track (thumb centre travels 11px in from each end). */}
              <div className="t-num relative mr-20 mt-1 h-4 text-[0.7rem] text-[var(--fg-muted)]">
                <span className="absolute left-[11px] -translate-x-1/2">1</span>
                {TIERS.map((t) => (
                  <span key={t.thresholdUnits} className={`absolute -translate-x-1/2 whitespace-nowrap transition-colors duration-500 ${units >= t.thresholdUnits ? "text-[var(--citrus)]" : ""}`} style={{ left: `calc(11px + (100% - 22px) * ${(t.thresholdUnits - 1) / (MAX - 1)})` }}>▲ {t.thresholdUnits}</span>
                ))}
              </div>
            </label>
            <div>
              <span className="t-label">Price for every buyer</span>
              <p className="t-price mt-1" aria-live="polite">
                <span key={String(price)} className="value-in">{f2(price)}</span>
                <span className="t-num ml-2 align-top text-base text-[var(--fg-muted)]">QUSDC</span>
              </p>
            </div>
            <p className="max-w-sm font-[family-name:var(--font-display)] text-xl italic leading-snug text-[var(--fg)] md:text-2xl">
              {next ? (
                <>{next.thresholdUnits - units} more {next.thresholdUnits - units === 1 ? "buyer" : "buyers"}, and everyone pays {f2(next.pricePerUnit)}.</>
              ) : (
                <>Full group. Everyone saves {saving.toFixed(0)}% and claims the difference back.</>
              )}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
