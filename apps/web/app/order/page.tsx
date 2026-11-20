import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderPageClient } from "@/components/order/order-page";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Order" };

export default function OrderPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <OrderPageClient />
    </Suspense>
  );
}
