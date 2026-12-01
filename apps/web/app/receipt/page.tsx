import type { Metadata } from "next";
import { Suspense } from "react";
import { ReceiptView } from "@/components/receipt";
import { ReceiptSkeleton } from "@/components/order/page-skeleton";

export const metadata: Metadata = { title: "Public receipt" };

export default function ReceiptPage() {
  return (
    <Suspense fallback={<ReceiptSkeleton />}>
      <ReceiptView />
    </Suspense>
  );
}
