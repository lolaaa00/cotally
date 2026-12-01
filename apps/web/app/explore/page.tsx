import type { Metadata } from "next";
import { OfferList } from "@/components/offer-list";

export const metadata: Metadata = { title: "Explore offers" };

export default function ExplorePage() {
  return (
    // The marketplace keeps its warm ivory canvas in both themes; the header and footer keep the site theme.
    <div className="surface-ivory bleed page-surface space-y-12 sm:space-y-16">
      <header className="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <p className="t-label">Explore · Live on-chain offers</p>
          <h1 className="mt-5 text-[clamp(2.75rem,6vw,5rem)] leading-[0.95] tracking-[-0.02em]">
            Explore <em>offers</em>
          </h1>
        </div>
        <p className="max-w-xl text-[1.125rem] leading-relaxed text-muted-foreground lg:col-span-5">
          Every listing is a real on-chain COTALLY order. Discovery may use the indexer for speed; each offer page re-reads live terms and balances from the contract.
        </p>
      </header>
      <OfferList limit={24} />
    </div>
  );
}
