import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { OfferList } from "@/components/offer-list";
import { Alert } from "@/components/ui/alert";
import { HomeHero } from "@/components/home/home-hero";
import { Reveal } from "@/components/home/reveal";

const steps = [
  { title: "Merchant commits to tiered prices", body: "A merchant publishes an offer with a maximum unit price, quantity thresholds and lower unit prices. Terms are immutable once created." },
  { title: "Buyers reserve units independently", body: "Each buyer deposits the maximum unit price × quantity from their own wallet. No organiser ever holds anyone else's money." },
  { title: "Volume sets one uniform price", body: "When funding closes, the final quantity selects the lowest published tier. Every buyer pays the same clearing price." },
  { title: "Accept, then pull settlement", body: "The merchant accepts within the acceptance window and withdraws exactly units × clearing price. Each buyer withdraws their own rebate." },
  { title: "Failure means full refunds", body: "If the minimum isn't reached, or the merchant doesn't accept in time, every buyer can claim their full deposit. No merchant, admin or API is involved." },
];
const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

function SectionLabel({ no, children }: { no: string; children: string }) {
  return (
    <div className="flex items-center gap-4">
      <span className="draw h-px w-10 bg-foreground" />
      <span className="t-label">{no} · {children}</span>
    </div>
  );
}

export default function Home() {
  return (
    <div className="space-y-24 sm:space-y-32">
      <HomeHero />

      {/* How it settles: an editorial sequence, not a row of cards. */}
      <Reveal aria-labelledby="how" className="space-y-12">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <SectionLabel no="01">Settlement</SectionLabel>
            <h2 id="how" className="t-h2 mt-6">
              <span className="line-mask"><span>How COTALLY settles</span></span>
              <span className="line-mask" style={d(120)}><span>a group <em>order</em></span></span>
            </h2>
          </div>
          <p className="max-w-xl text-[1.125rem] leading-relaxed text-muted-foreground lg:col-span-5" data-reveal style={d(200)}>
            Every rule below is enforced by one immutable contract on QIE. Nobody can hold, redirect or delay a buyer&apos;s money: not COTALLY, and not the merchant.
          </p>
        </div>
        <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map(({ title, body }, i) => (
            <li key={title} className="step-glow border-t border-foreground/80 pt-5" data-reveal style={d(i * 180)}>
              <span className="step-no font-display text-[3.25rem] leading-none text-muted-foreground/70">{String(i + 1).padStart(2, "0")}</span>
              <p className="mt-4 text-[1.0625rem] font-medium leading-snug">{title}</p>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </Reveal>

      {/* Worked example: why the price steps are checked before an offer goes live. */}
      <Reveal className="grid gap-10 lg:grid-cols-12" aria-labelledby="example">
        <div className="lg:col-span-5">
          <SectionLabel no="02">Worked example</SectionLabel>
          <h2 id="example" className="t-h2 mt-6">
            <span className="line-mask"><span>Why 81,</span></span>
            <span className="line-mask" style={d(120)}><span>not a round <em>80?</em></span></span>
          </h2>
          <p className="mt-6 text-[1.0625rem] leading-relaxed text-muted-foreground" data-reveal style={d(200)}>
            At 80, the tenth buyer would cut the merchant&apos;s takings from 810 to 800, because the new price applies to all ten units. Before an offer goes live, COTALLY checks every possible group size, warns the merchant wherever a discount would leave them worse off, and suggests the smallest fix. It is a warning, not a rule: the contract settles whatever terms the merchant signs.
          </p>
        </div>
        <div className="lg:col-span-6 lg:col-start-7" data-reveal style={d(160)}>
          <table className="w-full tabular">
            <caption className="sr-only">Example tier table</caption>
            <thead className="text-left">
              <tr><th className="t-label pb-3 font-normal">Units funded</th><th className="t-label pb-3 font-normal">Unit price</th></tr>
            </thead>
            <tbody className="divide-y divide-border border-y border-border">
              <tr><td className="py-4 text-lg">1 – 4</td><td className="py-4"><span className="font-display text-[2rem] leading-none">100</span> <span className="text-muted-foreground">QUSDC · deposit</span></td></tr>
              <tr><td className="py-4 text-lg">5 – 9</td><td className="py-4"><span className="font-display text-[2rem] leading-none">90</span> <span className="text-muted-foreground">QUSDC</span></td></tr>
              <tr><td className="py-4 text-lg">10+</td><td className="py-4"><span className="font-display text-[2rem] leading-none">81</span> <span className="text-muted-foreground">QUSDC</span></td></tr>
            </tbody>
          </table>
          <p className="mt-6 leading-relaxed text-muted-foreground">
            Five buyers each fund 1 unit and deposit 100. Funding closes at 5 units, the merchant accepts and withdraws 450, and each buyer withdraws a 10 rebate. If fewer than the minimum fund, everyone reclaims 100.
          </p>
        </div>
      </Reveal>

      {/* The marketplace keeps its warm ivory canvas in both themes. */}
      <Reveal aria-labelledby="offers" className="surface-ivory bleed space-y-10 py-16 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionLabel no="03">On COTALLY now</SectionLabel>
            <h2 id="offers" className="t-h2 mt-6"><span className="line-mask"><span>Live <em>offers</em></span></span></h2>
          </div>
          <Link href="/explore" className="group inline-flex items-center gap-2 font-medium">
            View all <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>
        <OfferList limit={6} compact />
      </Reveal>

      {/* Limits stated plainly on the home page; network and token diagnostics live on /status. */}
      <Reveal className="grid gap-10 lg:grid-cols-12" aria-label="Limitations">
        <div className="lg:col-span-4">
          <h2 className="flex items-center gap-2.5 font-display text-[1.75rem] leading-tight"><ShieldCheck className="size-5" aria-hidden /> What COTALLY does not do</h2>
          <p className="mt-3 text-muted-foreground">Contract addresses, tokens and live checks are on the <Link href="/status" className="underline underline-offset-4">status page</Link>.</p>
        </div>
        <div className="min-w-0 space-y-4 lg:col-span-8">
          <Alert variant="warning" title="Payment rules, not delivery guarantees">
            Merchant acceptance finalises the <em>financial</em> order only. COTALLY has no shipping oracle or dispute process: it cannot force a merchant to deliver after
            claiming proceeds. Only buy from merchants whose off-chain fulfilment you trust.
          </Alert>
          <Alert variant="info" title="Token and network risk">
            Mainnet payments use QUSDC, which is USDC bridged to QIE, not Circle-issued native USDC. Accounts holding QUSDC&apos;s vault role can burn tokens from any address, including deposits held by COTALLY, and COTALLY cannot prevent it.
            Claims require a transaction and native QIE for gas.
          </Alert>
        </div>
      </Reveal>
    </div>
  );
}
