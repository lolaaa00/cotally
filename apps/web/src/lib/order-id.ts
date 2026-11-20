import { isSupportedChainId } from "@cotally/chain";

/** Parse `<chainId>:<orderId>` from a URL query parameter. Returns null for anything malformed. */
export function parseOrderRef(raw: string | null | undefined): { chainId: number; orderId: bigint } | null {
  if (!raw) return null;
  const m = /^(\d{1,7}):([1-9]\d{0,30})$/.exec(raw.trim());
  if (!m) return null;
  const chainId = Number(m[1]);
  if (!isSupportedChainId(chainId)) return null;
  return { chainId, orderId: BigInt(m[2]!) };
}

export const orderHref = (chainId: number, orderId: bigint | string) => `/order?id=${chainId}:${orderId}`;
export const receiptHref = (chainId: number, orderId: bigint | string) => `/receipt?id=${chainId}:${orderId}`;
