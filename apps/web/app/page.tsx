import Link from "next/link";
import { ArrowRight, BadgePercent, HandCoins, ShieldCheck, Undo2, Store, Users } from "lucide-react";
import { OfferList } from "@/components/offer-list";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { NetworkFacts } from "@/components/network-facts";

const steps = [
  { Icon: Store, title: "Merchant commits to tiered prices", body: "A merchant publishes an offer with a maximum unit price, quantity thresholds and lower unit prices. Terms are immutable once created." },
  { Icon: Users, title: "Buyers reserve units independently", body: "Each buyer deposits the maximum unit price × quantity from their own wallet. No organiser ever holds anyone else's money." },
  { Icon: BadgePercent, title: "Volume sets one uniform price", body: "When funding closes, the final quantity selects the lowest published tier. Every buyer pays the same clearing price." },
  { Icon: HandCoins, title: "Accept, then pull settlement", body: "The merchant accepts within the acceptance window and withdraws exactly units × clearing price. Each buyer withdraws their own rebate." },
  { Icon: Undo2, title: "Failure means full refunds", body: "If the minimum isn't reached, or the merchant doesn't accept in time, every buyer can claim their full deposit — no merchant, admin or API needed." },
];

export default function Home() {
  return (
    <div className="space-y-16">
      <section className="grid gap-8 pt-4 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div className="space-y-5">
          <p className="text-sm font-medium text-primary">Group procurement on QIE</p>
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-6xl">Together, we buy better.</h1>
          <p className="max-w-xl text-lg text-muted-foreground text-pretty">
            Buyers pool committed demand; merchants get volume they can plan around. COTALLY checks every possible group size so a discount never makes the merchant worse off,
            then locks the terms on QIE. The final group size sets one price for everyone, and rebates or refunds are paid by contract rules, not by whoever collected the money.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/explore" className={buttonVariants({ size: "lg" })}>
              Browse offers <ArrowRight />
            </Link>
            <Link href="/create" className={buttonVariants({ size: "lg", variant: "outline" })}>
              Create a merchant offer
            </Link>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-5 text-sm">
          <p className="mb-3 font-semibold">Worked example</p>
          <table className="w-full tabular">
            <caption className="sr-only">Example tier table</caption>
            <thead className="text-left text-xs text-muted-foreground">
              <tr><th className="pb-2 font-medium">Units funded</th><th className="pb-2 font-medium">Unit price</th></tr>
            </thead>
            <tbody className="divide-y">
              <tr><td className="py-2">1 – 4</td><td>100 QUSDC (deposit)</td></tr>
              <tr><td className="py-2">5 – 9</td><td>90 QUSDC</td></tr>
              <tr><td className="py-2">10+</td><td>81 QUSDC</td></tr>
            </tbody>
          </table>
          <p className="mt-4 text-muted-foreground">
            Five buyers each fund 1 unit and deposit 100. Funding closes at 5 units, the merchant accepts and withdraws 450, and each buyer withdraws a 10 rebate.
            If fewer than the minimum fund, everyone reclaims 100.
          </p>
          <p className="mt-3 border-l-2 border-danger pl-3 text-muted-foreground">
            Why 81 and not a round 80? At 80, the tenth buyer would cut the merchant&apos;s takings from 810 to 800, because the new price applies to all ten units.
            COTALLY catches these cliffs before an offer goes live and suggests the smallest fix.
          </p>
        </div>
      </section>

      <section aria-labelledby="how" className="space-y-6">
        <h2 id="how" className="text-2xl font-semibold tracking-tight">How COTALLY settles a group order</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map(({ Icon, title, body }, i) => (
            <li key={title} className="rounded-xl border bg-card p-4">
              <Icon className="mb-3 size-5 text-primary" aria-hidden />
              <p className="text-xs text-muted-foreground">Step {i + 1}</p>
              <p className="mt-1 font-medium">{title}</p>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="offers" className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 id="offers" className="text-2xl font-semibold tracking-tight">Live offers</h2>
          <Link href="/explore" className="text-sm font-medium text-primary">View all</Link>
        </div>
        <OfferList limit={6} compact />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <NetworkFacts />
        <div className="min-w-0 space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="size-5 text-primary" aria-hidden /> What COTALLY does not do</h2>
          <Alert variant="warning" title="Payment rules, not delivery guarantees">
            Merchant acceptance finalises the <em>financial</em> order only. COTALLY has no shipping oracle or dispute process: it cannot force a merchant to deliver after
            claiming proceeds. Only buy from merchants whose off-chain fulfilment you trust.
          </Alert>
          <Alert variant="info" title="Token and network risk">
            Mainnet payments use QUSDC, which is USDC bridged to QIE — not Circle-issued native USDC. Accounts holding QUSDC&apos;s vault role can burn tokens from any address, including deposits held by COTALLY, and COTALLY cannot prevent it.
            Claims require a transaction and native QIE for gas.
          </Alert>
        </div>
      </section>
    </div>
  );
}
