import type { Metadata } from "next";
import { Hero } from "@/design/prototype/hero";
import { Marketplace } from "@/design/prototype/marketplace";
import { PricingStaircase } from "@/design/prototype/pricing";

export const metadata: Metadata = { title: "Visual direction prototype", robots: { index: false, follow: false } };

/** Phase 2 refinement: three key compositions for review. Not linked from the app; no live data or money. */
export default function Prototype() {
  return (
    <main>
      <Hero />
      <div className="tone-night"><div className="horizon" /></div>
      <Marketplace />
      <PricingStaircase />
    </main>
  );
}
