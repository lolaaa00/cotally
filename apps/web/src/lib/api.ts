import type { ApiEnvelope } from "@cotally/shared";
import { API_BASE_URL } from "./config";

/** Thin API client. The API is optional: every caller must handle `null` / errors and fall back to chain reads. */
export class ApiUnavailable extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<{ data: T; meta?: Record<string, unknown> }> {
  if (!API_BASE_URL) throw new ApiUnavailable("API not configured for this build", "NOT_CONFIGURED");
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/api/v1${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ApiUnavailable("COTALLY API is unreachable", "INDEXER_UNAVAILABLE");
  }
  let body: ApiEnvelope<T>;
  try {
    body = (await res.json()) as ApiEnvelope<T>;
  } catch {
    throw new ApiUnavailable(`API returned HTTP ${res.status}`, "INTERNAL");
  }
  if (body.error || body.data === null) throw new ApiUnavailable(body.error?.message ?? "API error", body.error?.code);
  return { data: body.data, meta: body.meta };
}

export type IndexerFreshness = {
  configured: boolean;
  state: string;
  lastIndexedBlock: number | null;
  lastSuccessAt: string | null;
  ageSeconds: number | null;
  stale: boolean;
  lagBlocks: number | null;
  lastError: string | null;
};

export type ApiOffer = {
  chainId: number;
  contractAddress: string;
  orderId: string;
  merchant: string;
  offerHash: string;
  baseUnitPrice: string;
  minUnits: number;
  maxUnits: number;
  fundingDeadline: number;
  acceptanceDeadline: number;
  integrity: string;
  title: string | null;
  productType: string | null;
  snapshot: { status: string; totalUnits: number; atBlock: number; consistent: boolean } | null;
  /** Committed discount tiers (base units as decimal strings). */
  tiers?: { thresholdUnits: number; pricePerUnit: string }[];
};
