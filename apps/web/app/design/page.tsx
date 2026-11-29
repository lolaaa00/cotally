import { ArrowRight, Sparkles } from "lucide-react";
import { priceAtUnits, formatTokenAmount, type PriceTier } from "@cotally/shared";
import { CategoryArt, CATEGORY_LABEL } from "@/components/brand/category-art";

/*
 * Phase 2 style guide. Not linked from the app. Everything here is a design example; prices are an
 * illustrative schedule computed with the real shared pricing function, never live balances.
 */

const U = 1_000_000n;
const EX_BASE = 5n * U;
const EX_TIERS: PriceTier[] = [
  { thresholdUnits: 6, pricePerUnit: 4_500_000n },
  { thresholdUnits: 10, pricePerUnit: 4_100_000n },
];
const fmt = (v: bigint) => formatTokenAmount(v, 6, { minFraction: 2 });

const SWATCHES = [
  { name: "Night plum", hex: "#141019", role: "Cinematic sections", ink: "#F7F5EF" },
  { name: "Aubergine", hex: "#211B2D", role: "Night surfaces", ink: "#F7F5EF" },
  { name: "Warm ivory", hex: "#F7F5EF", role: "Editorial sections", ink: "#1B1622" },
  { name: "Citrus", hex: "#D8F36A", role: "Action · price unlocked", ink: "#1B1622" },
  { name: "Lilac", hex: "#B8A4F7", role: "The collective", ink: "#1B1622" },
  { name: "Electric violet", hex: "#7B5CFF", role: "Gradient depth", ink: "#F7F5EF" },
  { name: "Cobalt", hex: "#3D5AFE", role: "Gradient depth", ink: "#F7F5EF" },
  { name: "Coral", hex: "#FF8A6B", role: "Attention", ink: "#1B1622" },
  { name: "Mint", hex: "#DCEBE2", role: "Settled", ink: "#1B1622" },
];

const CATEGORIES = ["workshop", "digital_product", "licence_seat", "service", "physical_goods", "other"] as const;

function Section({ tone, atmo, children, id }: { tone: "night" | "ivory"; atmo?: boolean; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={`tone-${tone} ${atmo ? (tone === "night" ? "atmo-night grain" : "atmo-ivory") : ""}`}>
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">{children}</div>
    </section>
  );
}

function ProductCard({ title, category, seed, funded, max, min, base, next, merchantImage }: { title: string; category: (typeof CATEGORIES)[number]; seed: number; funded: number; max: number; min: number; base: string; next?: string; merchantImage?: boolean }) {
  return (
    <article className="product-card">
      <div className="media relative">
        {merchantImage ? (
          <div className="flex h-full w-full items-center justify-center bg-[var(--surface-2)] p-6 text-center">
            <span className="t-label">Merchant photo shown here when provided</span>
          </div>
        ) : (
          <CategoryArt category={category} seed={seed} className="h-full w-full" />
        )}
        <span className="chip chip-open absolute left-3 top-3 bg-[var(--surface)]/80 backdrop-blur">Funding</span>
        {merchantImage ? null : <span className="t-label absolute bottom-3 right-3 text-[0.65rem] text-white/70">{CATEGORY_LABEL[category]} · artwork</span>}
      </div>
      <div className="space-y-4 p-5">
        <h3 className="t-h3">{title}</h3>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="t-label">From</p>
            <p className="t-num text-2xl font-medium">{base} <span className="text-sm text-[var(--fg-muted)]">QUSDC</span></p>
          </div>
          {next ? <span className="chip chip-unlock">{next}</span> : null}
        </div>
        <div className="space-y-1.5">
          <div className="meter"><span style={{ width: `${(funded / max) * 100}%` }} /></div>
          <p className="t-num flex justify-between text-sm text-[var(--fg-muted)]"><span>{funded} / {max} funded</span><span>min {min}</span></p>
        </div>
      </div>
    </article>
  );
}

function TierStepper({ funded }: { funded: number }) {
  const bands = [{ from: 1, price: EX_BASE }, ...EX_TIERS.map((t) => ({ from: t.thresholdUnits, price: t.pricePerUnit }))];
  const current = priceAtUnits(EX_BASE, EX_TIERS, funded);
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {bands.map((b, i) => {
        const active = b.price === current;
        const reached = funded >= b.from;
        return (
          <div key={b.from} className={`card p-5 ${active ? "ring-2 ring-[var(--accent)]" : ""}`} style={active ? { background: "var(--surface-2)" } : undefined}>
            <p className="t-label">{i === 0 ? "Deposit price" : `From ${b.from} buyers`}</p>
            <p className={`t-price mt-2 ${active && i > 0 ? "price-drop" : ""}`}>{fmt(b.price)}</p>
            <p className="mt-2 text-sm text-[var(--fg-muted)]">{reached ? (active ? "Current price for everyone" : "Unlocked") : `${b.from - funded} more to unlock`}</p>
          </div>
        );
      })}
    </div>
  );
}

export default function DesignPreview() {
  return (
    <main>
      {/* 1. Cinematic night hero sample */}
      <Section tone="night" atmo>
        <p className="t-label">COTALLY design system · preview, not production</p>
        <h1 className="t-display-xl mt-6 max-w-5xl">
          More together.
          <br />
          <em className="text-[var(--citrus)]">Less</em> per person.
        </h1>
        <p className="t-lead mt-8 max-w-2xl">
          Buyers pool real demand, merchants publish prices that stay fair at every group size, and one contract on QIE settles the same price for everyone.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <button className="btn btn-primary">Explore offers <ArrowRight className="size-4" /></button>
          <button className="btn btn-ghost">Create an offer</button>
        </div>
        <div className="mt-16 grid grid-cols-2 gap-6 border-t border-[var(--line)] pt-8 sm:grid-cols-4">
          {[["1", "Individual buyers"], ["10", "Group size"], ["4.10", "Price each (illustrative)"], ["0", "Organisers holding money"]].map(([n, l]) => (
            <div key={l}><p className="t-display">{n}</p><p className="t-label mt-2">{l}</p></div>
          ))}
        </div>
      </Section>

      {/* 2. Palette */}
      <Section tone="ivory">
        <p className="t-label">01 · Colour</p>
        <h2 className="t-h2 mt-3 max-w-3xl">Night for drama, ivory for reading, <em>citrus</em> only where value is unlocked.</h2>
        <div className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {SWATCHES.map((s) => (
            <div key={s.hex} className="overflow-hidden rounded-[18px] border border-[var(--line)]">
              <div className="flex h-28 items-end p-4" style={{ background: s.hex, color: s.ink }}><span className="t-num text-sm">{s.hex}</span></div>
              <div className="p-4"><p className="font-semibold">{s.name}</p><p className="text-sm text-[var(--fg-muted)]">{s.role}</p></div>
            </div>
          ))}
        </div>
        <p className="mt-6 max-w-3xl text-sm text-[var(--fg-muted)]">In dark mode, ivory sections become warm “dusk paper” (#221D1A) instead of disappearing, so pages keep their light-and-shade rhythm. Light/dark still follows the system setting, exactly as today.</p>
      </Section>

      {/* 3. Typography */}
      <Section tone="night">
        <p className="t-label">02 · Typography</p>
        <div className="mt-10 grid gap-12 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-8">
            <div><p className="t-label">Display · Instrument Serif</p><p className="t-display mt-3">The tenth buyer <em>shouldn’t</em> cost you money.</p></div>
            <div><p className="t-label">Heading · Geist 600</p><p className="t-h3 mt-3">Every quantity checked before you publish</p></div>
            <div><p className="t-label">Body · Geist 17px</p><p className="mt-3 max-w-xl text-[var(--fg-muted)]">Each discount tier reprices every unit already sold. COTALLY tests every group size from your minimum to your maximum and proposes the smallest fix.</p></div>
          </div>
          <div className="card p-8">
            <p className="t-label">Numbers · serif display + mono</p>
            <p className="t-price mt-4">4.10</p>
            <p className="t-num mt-2 text-[var(--fg-muted)]">QUSDC per seat · 10 seats · <span className="text-[var(--citrus)]">−18%</span></p>
            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-[var(--line)] pt-6 t-num text-sm">
              <div><p className="t-label">Deposit</p><p className="mt-1 text-lg">5.00</p></div>
              <div><p className="t-label">Rebate</p><p className="mt-1 text-lg">0.90</p></div>
              <div><p className="t-label">You pay</p><p className="mt-1 text-lg">4.10</p></div>
            </div>
          </div>
        </div>
      </Section>

      {/* 4. Marketplace cards */}
      <Section tone="ivory" atmo>
        <p className="t-label">03 · Marketplace</p>
        <h2 className="t-h2 mt-3">Editorial product cards</h2>
        <p className="t-lead mt-4 max-w-2xl">Merchant photography first. Where a merchant has none, original category artwork fills the frame; it is always labelled as artwork.</p>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <ProductCard title="Solidity security workshop · live seat" category="workshop" seed={1} funded={7} max={10} min={4} base="5.00" next="3 more → 4.10" merchantImage />
          <ProductCard title="Design system starter kit" category="digital_product" seed={2} funded={12} max={40} min={10} base="1.20" next="8 more → 0.95" />
          <ProductCard title="Team licence, 12 months" category="licence_seat" seed={3} funded={3} max={20} min={5} base="2.40" />
        </div>
        <p className="mt-6 text-sm text-[var(--fg-muted)]">Sample titles and numbers on this page are design examples only, not real offers.</p>
      </Section>

      {/* 5. Category artwork */}
      <Section tone="night">
        <p className="t-label">04 · Category artwork (fallback only)</p>
        <h2 className="t-h2 mt-3 max-w-3xl">Many small units becoming <em>one</em> form, drawn per category.</h2>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-3">
          {CATEGORIES.map((c, i) => (
            <figure key={c} className="overflow-hidden rounded-[18px] border border-[var(--line)]">
              <CategoryArt category={c} seed={i} className="aspect-[4/3] w-full" title={`${CATEGORY_LABEL[c]} artwork`} />
              <figcaption className="t-label p-3">{CATEGORY_LABEL[c]}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      {/* 6. Pricing interaction */}
      <Section tone="ivory">
        <p className="t-label">05 · Collective price</p>
        <h2 className="t-h2 mt-3">Tiers that read like a staircase</h2>
        <p className="t-lead mt-4 max-w-2xl">Illustrative schedule computed with the shared pricing function: 7 of 10 seats funded.</p>
        <div className="mt-10"><TierStepper funded={7} /></div>
      </Section>

      {/* 7. Controls and states */}
      <Section tone="night" atmo>
        <p className="t-label">06 · Controls and states</p>
        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          <div className="space-y-6">
            <div className="flex flex-wrap gap-3">
              <button className="btn btn-primary"><Sparkles className="size-4" /> Join for 5.00 QUSDC</button>
              <button className="btn btn-ghost">Receipt</button>
              <button className="btn btn-primary" disabled>Approve exactly 5.00</button>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="chip chip-open">Funding</span>
              <span className="chip chip-unlock">Price unlocked</span>
              <span className="chip chip-settled">Settled</span>
              <span className="chip chip-attention">Awaiting merchant</span>
              <span className="chip chip-danger">Refund available</span>
            </div>
          </div>
          <div className="tone-ivory space-y-3 rounded-[32px] p-6">
            <p className="t-label">Transaction</p>
            <ol className="space-y-3">
              {[["Approve exact amount", "Confirmed", "chip-settled"], ["Deposit", "Waiting for wallet", "chip-open"], ["On-chain receipt", "Not started", ""]].map(([s, st, c]) => (
                <li key={s} className="flex items-center justify-between gap-4 border-b border-[var(--line)] pb-3 last:border-0">
                  <span className="font-medium">{s}</span><span className={`chip ${c}`}>{st}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Section>
    </main>
  );
}
