"use client";
import type { Hex } from "viem";
import { useOfferMetadata } from "@/hooks/use-metadata";

/**
 * An order's title, shown only after the browser has verified its description against the on-chain hash.
 * Until then (or if the description is missing or tampered with) it falls back to the order number.
 */
export function OrderTitle({ orderId, offerHash }: { orderId: bigint; offerHash: Hex }) {
  const m = useOfferMetadata(offerHash);
  const title = m.data?.status === "VERIFIED" ? m.data.metadata.title : null;
  return title ? (
    <>
      <span className="block">{title}</span>
      <span className="block text-xs font-normal text-muted-foreground">Order #{orderId.toString()}</span>
    </>
  ) : (
    <>Order #{orderId.toString()}</>
  );
}
