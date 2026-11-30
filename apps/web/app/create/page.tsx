import type { Metadata } from "next";
import { CreateOffer } from "@/components/create/create-offer";

export const metadata: Metadata = { title: "Create an offer" };

export default function CreatePage() {
  return (
    <div className="space-y-12 sm:space-y-16">
      <header className="grid gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <p className="t-label">For merchants · Five steps</p>
          <h1 className="mt-5 text-[clamp(2.75rem,6vw,5rem)] leading-[0.95] tracking-[-0.02em]">Create a group <em>offer</em></h1>
        </div>
        <p className="max-w-xl text-[1.125rem] leading-relaxed text-muted-foreground lg:col-span-5">Publish binding quantity-discount terms. Buyers fund independently; the contract enforces the price, your payout and their refunds.</p>
      </header>
      <CreateOffer />
    </div>
  );
}
