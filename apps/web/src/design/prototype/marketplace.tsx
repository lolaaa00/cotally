"use client";
import { useRef } from "react";
import { ArrowUpRight } from "lucide-react";
import type { PRODUCT_TYPES } from "@cotally/shared";
import { CATEGORY_LABEL } from "@/components/brand/category-art";
import { OfferImage } from "@/components/brand/offer-image";
import { useReveal } from "../use-reveal";

type Cat = (typeof PRODUCT_TYPES)[number];
type Sample = { no: string; title: string; merchant: string; category: Cat; from: string; to: string; at: number; funded: number; max: number; min: number; tiers: number[]; closes: string };

// Design examples only (labelled on screen). Real pages render merchant photos first, artwork as fallback.
const FEATURE: Sample = { no: "01", title: "Smart-contract security, a live evening workshop", merchant: "Kestrel Workshop", category: "workshop", from: "5.00", to: "4.10", at: 10, funded: 7, max: 10, min: 4, tiers: [6, 10], closes: "2 days" };
const SIDE: Sample[] = [
  { no: "02", title: "Design-system starter kit", merchant: "Oriel Studio", category: "digital_product", from: "1.20", to: "0.95", at: 30, funded: 12, max: 40, min: 10, tiers: [20, 30], closes: "5 days" },
  { no: "03", title: "Team licence, twelve months", merchant: "Tamarind Software", category: "licence_seat", from: "2.40", to: "1.90", at: 15, funded: 3, max: 20, min: 5, tiers: [10, 15], closes: "9 days" },
];
const LEDGER: Sample[] = [
  { no: "04", title: "Studio portrait session", merchant: "Clay Hour", category: "service", from: "4.00", to: "3.20", at: 8, funded: 6, max: 8, min: 3, tiers: [5, 8], closes: "14 h" },
  { no: "05", title: "Ceramic pour-over set", merchant: "Clay Hour", category: "physical_goods", from: "3.50", to: "2.80", at: 12, funded: 9, max: 12, min: 6, tiers: [9, 12], closes: "1 day" },
  { no: "06", title: "Community meetup ticket", merchant: "Builders Meetup", category: "other", from: "0.50", to: "0.30", at: 50, funded: 31, max: 50, min: 20, tiers: [30, 50], closes: "3 days" },
];

function onSheen(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
  e.currentTarget.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
}

/** Funding rule with tier ticks: progress reads against the price steps, not as a generic bar. */
function FundingRule({ s, compact }: { s: Sample; compact?: boolean }) {
  return (
    <div>
      <div className="relative h-[3px] bg-[var(--line)]">
        <span className="draw absolute inset-y-0 left-0 bg-[var(--fg)]" style={{ width: `${(s.funded / s.max) * 100}%`, "--d": "300ms" } as React.CSSProperties} />
        {s.tiers.map((t) => (
          <span key={t} className={`absolute -top-[5px] h-[13px] w-px ${s.funded >= t ? "bg-[var(--fg)]" : "bg-[var(--fg-muted)]"}`} style={{ left: `${(t / s.max) * 100}%` }} />
        ))}
      </div>
      <p className="t-num mt-2.5 flex justify-between gap-3 whitespace-nowrap text-[0.8125rem] text-[var(--fg-muted)]">
        <span><strong className="font-semibold text-[var(--fg)]">{s.funded}</strong>/{s.max}{compact ? "" : " joined"}</span>
        <span>{s.tiers.find((t) => t > s.funded) ? <><strong className="font-semibold text-[var(--fg)]">{s.tiers.find((t) => t > s.funded)! - s.funded}</strong> to next{compact ? "" : " price"}</> : "best price"}</span>
      </p>
    </div>
  );
}

function PriceLine({ s, large }: { s: Sample; large?: boolean }) {
  return (
    <p className={`flex items-baseline gap-3 ${large ? "text-4xl sm:text-5xl" : "text-2xl"}`}>
      <span className="font-[family-name:var(--font-display)]">{s.to}</span>
      <span className="t-num text-sm text-[var(--fg-muted)] line-through decoration-1">{s.from}</span>
      <span className="t-meta">QUSDC each at {s.at}</span>
    </p>
  );
}

export function Marketplace() {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  return (
    <section ref={root} id="market" className="tone-ivory grid-paper relative">
      {/* Registration marks at the grid corners of the spread */}
      {[["8.33%", "88px"], ["91.66%", "88px"], ["8.33%", "calc(100% - 88px)"], ["91.66%", "calc(100% - 88px)"]].map(([l, t], i) => (
        <span key={i} className="crosshair hidden lg:block" style={{ left: l, top: t }} />
      ))}
      <div className="mx-auto max-w-[1320px] px-5 py-20 sm:px-10 lg:py-28">
        <header className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="flex items-center gap-4"><span className="draw h-px w-10 bg-[var(--fg)]" /><span className="t-label">02 · This week on COTALLY</span></div>
            <h2 className="t-display mt-6">
              <span className="line-mask"><span>Bought better,</span></span>
              <span className="line-mask" style={{ "--d": "140ms" } as React.CSSProperties}><span><em>together.</em></span></span>
            </h2>
          </div>
          <p className="t-lead lg:col-span-4 lg:col-start-9" data-reveal style={{ "--d": "200ms" } as React.CSSProperties}>
            Every offer prices the group, not the person. The more who join, the less each pays, and the merchant still comes out ahead.
          </p>
        </header>

        <div className="mt-14 grid gap-10 lg:mt-20 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-0">
          {/* Feature: large, cropped wide, type set beneath like a magazine lead */}
          <article className="group lg:col-span-7" data-reveal>
            <a href="#pricing" className="block" onPointerMove={onSheen}>
              <div className="media-frame aspect-[5/4] rounded-[4px]">
                <div className="media-inner h-full w-full"><OfferImage category={FEATURE.category} alt={FEATURE.title} priority /></div>
                <span className="t-label absolute left-5 top-5 z-10 !text-white/80">No. {FEATURE.no} · {CATEGORY_LABEL[FEATURE.category]}</span>
                <span className="absolute bottom-5 right-5 z-10 inline-flex items-center gap-2 rounded-full bg-[var(--citrus)] px-3.5 py-1.5 font-mono text-[0.7rem] uppercase tracking-wider text-[var(--ink)]">3 more → {FEATURE.to}</span>
              </div>
              <div className="mt-7 grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
                <div>
                  <p className="t-meta"><strong>{FEATURE.merchant}</strong> · closes in {FEATURE.closes}</p>
                  <h3 className="mt-3 max-w-xl font-[family-name:var(--font-display)] text-3xl leading-[1.05] sm:text-4xl">{FEATURE.title}</h3>
                </div>
                <span className="inline-flex size-14 items-center justify-center rounded-full border border-[var(--fg)] transition-transform duration-500 [transition-timing-function:var(--ease-enter)] group-hover:-rotate-45 group-hover:bg-[var(--fg)] group-hover:text-[var(--bg)]"><ArrowUpRight className="size-5" /></span>
              </div>
              <div className="mt-6 grid gap-5 border-t border-[var(--line)] pt-5 sm:grid-cols-2">
                <PriceLine s={FEATURE} large />
                <FundingRule s={FEATURE} />
              </div>
            </a>
            {/* Editorial aside in the open space: why the price is 4.10, not a round 4.00. */}
            <aside className="mt-16 hidden max-w-md border-l border-[var(--fg)] pl-6 lg:block" data-reveal style={{ "--d": "240ms" } as React.CSSProperties}>
              <p className="t-label">Why 4.10, not 4.00?</p>
              <p className="mt-3 font-[family-name:var(--font-display)] text-2xl leading-snug">
                At 4.00 the tenth seat would earn the merchant less than nine did. COTALLY checks every group size before an offer goes live, so the last buyer to join never costs anyone.
              </p>
            </aside>
          </article>

          {/* Secondary pieces: offset down the grid, different crops, generous air between */}
          <div className="grid gap-12 sm:grid-cols-2 lg:col-span-4 lg:col-start-9 lg:grid-cols-1 lg:pt-24">
            {SIDE.map((s, i) => (
              <article key={s.no} className="group" data-reveal style={{ "--d": `${180 + i * 140}ms` } as React.CSSProperties}>
                <a href="#pricing" className="block" onPointerMove={onSheen}>
                  <div className={`media-frame rounded-[4px] ${i === 0 ? "aspect-[4/5]" : "aspect-[16/11]"}`}>
                    <div className="media-inner h-full w-full"><OfferImage category={s.category} alt={s.title} /></div>
                    <span className="t-label absolute left-4 top-4 z-10 !text-white/80">No. {s.no}</span>
                  </div>
                  <p className="t-meta mt-5"><strong>{s.merchant}</strong> · closes in {s.closes}</p>
                  <h3 className="mt-2 font-[family-name:var(--font-display)] text-2xl leading-tight">{s.title}</h3>
                  <div className="mt-4 space-y-4"><PriceLine s={s} /><FundingRule s={s} /></div>
                </a>
              </article>
            ))}
          </div>
        </div>

        {/* Closing-soon ledger: editorial rows instead of another grid of cards */}
        <div className="mt-24" data-reveal>
          <div className="flex items-end justify-between gap-6 border-b border-[var(--fg)] pb-4">
            <h3 className="font-[family-name:var(--font-display)] text-3xl">Closing soon</h3>
            <span className="t-label">Sorted by time left</span>
          </div>
          <ol>
            {LEDGER.map((s, i) => (
              <li key={s.no} className="group grid grid-cols-[3rem_1fr_auto] items-center gap-4 border-b border-[var(--line)] py-5 sm:grid-cols-[3rem_5rem_1fr_12rem_8rem_auto] sm:gap-6" data-reveal style={{ "--d": `${i * 90}ms` } as React.CSSProperties}>
                <span className="t-num text-sm text-[var(--fg-muted)]">{s.no}</span>
                <span className="hidden aspect-[5/4] overflow-hidden rounded-[3px] sm:block [&_img]:transition-transform [&_img]:duration-700 group-hover:[&_img]:scale-110 [&_span]:hidden"><OfferImage category={s.category} alt="" /></span>
                <span>
                  <span className="block text-lg font-medium leading-snug transition-transform duration-500 [transition-timing-function:var(--ease-enter)] group-hover:translate-x-1">{s.title}</span>
                  <span className="t-meta">{s.merchant}</span>
                </span>
                <span className="hidden sm:block"><FundingRule s={s} compact /></span>
                <span className="t-meta hidden sm:block"><strong>{s.closes}</strong> left</span>
                <span className="font-[family-name:var(--font-display)] text-2xl">{s.to}</span>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-[var(--fg-muted)]">Titles, merchants and figures on this page are design examples, not real offers.</p>
        </div>
      </div>
    </section>
  );
}
