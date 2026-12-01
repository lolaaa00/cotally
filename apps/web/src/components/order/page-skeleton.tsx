import { Skeleton } from "../ui/skeleton";

/**
 * Loading states shaped like the finished pages and at least a screen tall, so nothing visible (the footer
 * included) moves when the real content replaces them.
 */
export function OrderPageSkeleton() {
  return (
    <div className="min-h-[100svh] space-y-12 sm:space-y-16" aria-busy="true" aria-label="Loading order" data-testid="order-skeleton">
      <div className="space-y-4">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-14 w-3/4 max-w-2xl" />
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-5 w-full max-w-xl" />
      </div>
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-6 lg:col-span-7">
          <Skeleton className="h-28" />
          <Skeleton className="h-48" />
          <Skeleton className="h-64" />
        </div>
        <div className="order-first space-y-4 lg:order-none lg:col-span-5">
          <Skeleton className="h-[26rem] rounded-[18px]" />
        </div>
      </div>
    </div>
  );
}

export function ReceiptSkeleton() {
  return (
    <div className="min-h-[100svh] space-y-8" aria-busy="true" aria-label="Loading receipt" data-testid="receipt-skeleton">
      <div className="space-y-4">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-14 w-2/3 max-w-xl" />
        <Skeleton className="h-6 w-64" />
      </div>
      <Skeleton className="h-24 rounded-[18px]" />
      <Skeleton className="h-56 rounded-[22px]" />
      <Skeleton className="h-96 rounded-[22px]" />
    </div>
  );
}
