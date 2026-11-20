import type { Metadata } from "next";
import { CreateOffer } from "@/components/create/create-offer";

export const metadata: Metadata = { title: "Create an offer" };

export default function CreatePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Create a group offer</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Publish binding quantity-discount terms. Buyers fund independently; the contract enforces the price, your payout and their refunds.</p>
      </div>
      <CreateOffer />
    </div>
  );
}
