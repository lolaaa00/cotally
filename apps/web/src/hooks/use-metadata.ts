"use client";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { verifyOfferIntegrity, type IntegrityResult } from "@cotally/shared";
import type { Hex } from "viem";
import { apiFetch, ApiUnavailable } from "@/lib/api";

export type MetadataState = IntegrityResult | { status: "API_UNAVAILABLE"; reason: string };

/**
 * Fetch committed metadata bytes and verify them LOCALLY against the on-chain offerHash.
 * The API is never trusted: whatever it returns is re-hashed in the browser.
 */
export function useOfferMetadata(offerHash: Hex | undefined) {
  return useQuery<MetadataState>({
    queryKey: ["metadata", offerHash],
    enabled: Boolean(offerHash),
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      try {
        const { data } = await apiFetch<{ canonicalJson: string }>(`/metadata/${offerHash}`);
        return verifyOfferIntegrity(data.canonicalJson, offerHash!);
      } catch (e) {
        if (e instanceof ApiUnavailable && (e.code === "METADATA_MISSING" || e.code === "NOT_FOUND")) return { status: "METADATA_MISSING" };
        return { status: "API_UNAVAILABLE", reason: e instanceof Error ? e.message : "unavailable" };
      }
    },
  });
}

/**
 * True once a page may render its order view without the description arriving later and pushing the layout
 * around: the description lookup has settled (verified, missing, invalid or unavailable), or `capMs` has passed
 * since the order itself loaded. The cap keeps a slow API from ever hiding the on-chain financial terms.
 */
export function useMetadataSettled(orderLoaded: boolean, metaPending: boolean, capMs = 1500) {
  const [capReached, setCapReached] = useState(false);
  useEffect(() => {
    if (!orderLoaded || !metaPending) return;
    const t = setTimeout(() => setCapReached(true), capMs);
    return () => clearTimeout(t);
  }, [orderLoaded, metaPending, capMs]);
  return orderLoaded && (!metaPending || capReached);
}
