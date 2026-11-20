/**
 * Off-chain mirror of CotallyOrders pricing and validation rules, used ONLY for UI previews and form
 * validation. The contract remains authoritative; the web app always re-reads on-chain values before
 * a transaction. Keep these constants in sync with CotallyOrders.sol (tests assert equality).
 */
export const LIMITS = {
  MAX_TIERS: 8,
  MAX_UNITS: 10_000,
  MAX_UNIT_PRICE: 10n ** 18n,
  MIN_FUNDING_WINDOW: 60,
  MAX_FUNDING_WINDOW: 30 * 86400,
  MIN_ACCEPTANCE_WINDOW: 60,
  MAX_ACCEPTANCE_WINDOW: 7 * 86400,
} as const;

export type PriceTier = { thresholdUnits: number; pricePerUnit: bigint };

export enum OrderStatus {
  OPEN = 0,
  AWAITING_ACCEPTANCE = 1,
  ACCEPTED = 2,
  FAILED_MINIMUM = 3,
  FAILED_ACCEPTANCE = 4,
  CANCELLED = 5,
}

export const STATUS_KEYS = ["OPEN", "AWAITING_ACCEPTANCE", "ACCEPTED", "FAILED_MINIMUM", "FAILED_ACCEPTANCE", "CANCELLED"] as const;
export type StatusKey = (typeof STATUS_KEYS)[number];

/** Plain-language status copy (09_UX_DESIGN_SYSTEM.md §6). Never claims delivery. */
export const STATUS_COPY: Record<StatusKey, { headline: string; detail: string }> = {
  OPEN: { headline: "Funding in progress", detail: "Buyers can still join. The discount shown is provisional until funding closes and the merchant accepts." },
  AWAITING_ACCEPTANCE: { headline: "Minimum met; awaiting merchant", detail: "Funding has closed. The merchant may accept before the acceptance deadline; otherwise every buyer can claim a full refund." },
  ACCEPTED: { headline: "Order financially accepted", detail: "The clearing price is final. The merchant can withdraw proceeds and each buyer can withdraw any rebate. Acceptance does not confirm delivery." },
  FAILED_MINIMUM: { headline: "Minimum was not reached", detail: "Every buyer can claim a full refund of their deposit. Refunds are not sent automatically — each buyer must claim." },
  FAILED_ACCEPTANCE: { headline: "Merchant did not accept in time", detail: "Every buyer can claim a full refund of their deposit. The merchant cannot withdraw anything." },
  CANCELLED: { headline: "Offer cancelled before contributions", detail: "The merchant cancelled before anyone joined. No funds were collected and none are owed." },
};

export function priceAtUnits(baseUnitPrice: bigint, tiers: readonly PriceTier[], units: number): bigint {
  let price = baseUnitPrice;
  for (const t of tiers) {
    if (units < t.thresholdUnits) break;
    price = t.pricePerUnit;
  }
  return price;
}

export function depositFor(baseUnitPrice: bigint, units: number): bigint {
  return baseUnitPrice * BigInt(units);
}

export function rebateFor(baseUnitPrice: bigint, clearingPrice: bigint, units: number): bigint {
  return (baseUnitPrice - clearingPrice) * BigInt(units);
}

export function nextTier(tiers: readonly PriceTier[], units: number): PriceTier | undefined {
  return tiers.find((t) => t.thresholdUnits > units);
}

export type DerivedStatusInput = {
  cancelled: boolean;
  accepted: boolean;
  totalUnits: number;
  minUnits: number;
  maxUnits: number;
  fundingDeadline: bigint;
  acceptanceDeadline: bigint;
};

/** Mirror of the contract's derived status for display between reads (e.g. countdown crossing a deadline). */
export function deriveStatus(o: DerivedStatusInput, nowSeconds: bigint): OrderStatus {
  if (o.cancelled) return OrderStatus.CANCELLED;
  if (o.accepted) return OrderStatus.ACCEPTED;
  const closed = nowSeconds >= o.fundingDeadline || o.totalUnits === o.maxUnits;
  if (!closed) return OrderStatus.OPEN;
  if (o.totalUnits < o.minUnits) return OrderStatus.FAILED_MINIMUM;
  return nowSeconds < o.acceptanceDeadline ? OrderStatus.AWAITING_ACCEPTANCE : OrderStatus.FAILED_ACCEPTANCE;
}

export type OfferTermsInput = {
  baseUnitPrice: bigint;
  minUnits: number;
  maxUnits: number;
  tiers: PriceTier[];
  fundingDeadline: number; // unix seconds
  acceptanceDeadline: number;
  nowSeconds: number;
  /** Safety margin added to "now" to allow for wallet confirmation time before the tx is mined. */
  submissionBufferSeconds?: number;
};

export type TermsIssue = { field: string; message: string };

/** Validate terms with the same rules as CotallyOrders._validateCreate. Returns [] when valid. */
export function validateOfferTerms(t: OfferTermsInput): TermsIssue[] {
  const issues: TermsIssue[] = [];
  const buf = t.submissionBufferSeconds ?? 0;
  if (t.baseUnitPrice <= 0n) issues.push({ field: "baseUnitPrice", message: "Base price must be greater than zero" });
  if (t.baseUnitPrice > LIMITS.MAX_UNIT_PRICE) issues.push({ field: "baseUnitPrice", message: "Base price exceeds the contract maximum" });
  if (!Number.isInteger(t.minUnits) || t.minUnits < 1) issues.push({ field: "minUnits", message: "Minimum must be at least 1 unit" });
  if (!Number.isInteger(t.maxUnits) || t.maxUnits < t.minUnits) issues.push({ field: "maxUnits", message: "Maximum must be at least the minimum" });
  if (t.maxUnits > LIMITS.MAX_UNITS) issues.push({ field: "maxUnits", message: `Maximum cannot exceed ${LIMITS.MAX_UNITS} units` });
  if (t.tiers.length < 1) issues.push({ field: "tiers", message: "Add at least one discount tier" });
  if (t.tiers.length > LIMITS.MAX_TIERS) issues.push({ field: "tiers", message: `At most ${LIMITS.MAX_TIERS} tiers` });
  let prevT = 0;
  let prevP = t.baseUnitPrice;
  t.tiers.forEach((tier, i) => {
    if (!Number.isInteger(tier.thresholdUnits) || tier.thresholdUnits <= prevT) issues.push({ field: `tiers.${i}.thresholdUnits`, message: "Thresholds must strictly increase" });
    else if (tier.thresholdUnits < t.minUnits || tier.thresholdUnits > t.maxUnits) issues.push({ field: `tiers.${i}.thresholdUnits`, message: "Threshold must be between the minimum and maximum units" });
    if (tier.pricePerUnit <= 0n) issues.push({ field: `tiers.${i}.pricePerUnit`, message: "Tier price must be greater than zero" });
    else if (tier.pricePerUnit >= prevP) issues.push({ field: `tiers.${i}.pricePerUnit`, message: "Each tier price must be lower than the previous price" });
    prevT = tier.thresholdUnits;
    prevP = tier.pricePerUnit;
  });
  const earliest = t.nowSeconds + LIMITS.MIN_FUNDING_WINDOW + buf;
  if (t.fundingDeadline < earliest) issues.push({ field: "fundingDeadline", message: "Funding deadline is too soon" });
  if (t.fundingDeadline > t.nowSeconds + LIMITS.MAX_FUNDING_WINDOW) issues.push({ field: "fundingDeadline", message: "Funding window cannot exceed 30 days" });
  const gap = t.acceptanceDeadline - t.fundingDeadline;
  if (gap < LIMITS.MIN_ACCEPTANCE_WINDOW) issues.push({ field: "acceptanceDeadline", message: "Acceptance deadline must be at least 60 seconds after the funding deadline" });
  if (gap > LIMITS.MAX_ACCEPTANCE_WINDOW) issues.push({ field: "acceptanceDeadline", message: "Acceptance window cannot exceed 7 days after funding closes" });
  return issues;
}
