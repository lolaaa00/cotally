import type { Metadata } from "next";
import { OfferList } from "@/components/offer-list";

export const metadata: Metadata = { title: "Explore offers" };

export default function ExplorePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Explore offers</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Every listing is a real on-chain COTALLY order. Discovery may use the indexer for speed; each offer page re-reads live terms and balances from the contract.
        </p>
      </div>
      <OfferList limit={24} />
    </div>
  );
}
