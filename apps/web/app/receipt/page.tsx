import type { Metadata } from "next";
import { Suspense } from "react";
import { ReceiptView } from "@/components/receipt";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Public receipt" };

export default function ReceiptPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <ReceiptView />
    </Suspense>
  );
}
