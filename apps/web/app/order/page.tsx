import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderPageClient } from "@/components/order/order-page";
import { OrderPageSkeleton } from "@/components/order/page-skeleton";

export const metadata: Metadata = { title: "Order" };

export default function OrderPage() {
  return (
    <Suspense fallback={<OrderPageSkeleton />}>
      <OrderPageClient />
    </Suspense>
  );
}
