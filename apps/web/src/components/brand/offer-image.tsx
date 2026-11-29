"use client";
import { useState } from "react";
import type { PRODUCT_TYPES } from "@cotally/shared";
import { cn } from "@/lib/utils";

type Category = (typeof PRODUCT_TYPES)[number];

/**
 * Offer imagery: the merchant's own photo first (https only, already validated by the offer schema and
 * hash-verified with the description). If there is none, or it fails to load, a COTALLY studio still for
 * the product category is shown instead and labelled as artwork, so it is never mistaken for the product.
 */
export function OfferImage({ src, category, alt, className, priority }: { src?: string | null; category: Category; alt: string; className?: string; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  const useMerchant = Boolean(src) && !failed;
  return (
    <div className={cn("relative h-full w-full", className)}>
      {useMerchant ? (
        // External merchant image: no referrer, lazy unless it is the lead image.
        <img src={src!} alt={alt} referrerPolicy="no-referrer" loading={priority ? "eager" : "lazy"} onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <>
          <img src={`/art/${category}.jpg`} alt="" loading={priority ? "eager" : "lazy"} className="h-full w-full object-cover" />
          <span className="pointer-events-none absolute bottom-3 left-3 z-10 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-white/55">COTALLY artwork</span>
        </>
      )}
    </div>
  );
}
