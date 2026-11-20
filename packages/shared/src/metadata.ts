import { z } from "zod";
import { keccak256, stringToBytes, type Hex } from "viem";
import { canonicalize, parseCanonical } from "./canonical.js";

export const OFFER_SCHEMA_ID = "cotally.offer.v1" as const;
export const MAX_METADATA_BYTES = 16 * 1024;

export const PRODUCT_TYPES = ["digital_product", "workshop", "licence_seat", "service", "physical_goods", "other"] as const;
export const FULFILMENT_METHODS = ["digital_download", "email", "online_session", "in_person", "shipping", "other"] as const;

/** Required verbatim acknowledgement embedded in every committed offer. */
export const DELIVERY_DISCLAIMER =
  "COTALLY settles payments on-chain only. Merchant acceptance does not prove delivery. Fulfilment is the merchant's off-chain responsibility.";

// No control characters other than \n and \t; trimmed; bounded.
const safeText = (min: number, max: number) =>
  z
    .string()
    .max(max)
    .refine((s) => s.trim() === s, "must not have leading/trailing whitespace")
    .refine((s) => s.length >= min, `must be at least ${min} characters`)
    // eslint-disable-next-line no-control-regex
    .refine((s) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(s), "contains control characters");

const httpsUrl = z
  .string()
  .max(500)
  .refine((s) => {
    try {
      const u = new URL(s);
      return u.protocol === "https:" && !u.username && !u.password;
    } catch {
      return false;
    }
  }, "must be an https:// URL without credentials");

export const offerMetadataSchema = z
  .object({
    schema: z.literal(OFFER_SCHEMA_ID),
    title: safeText(3, 120),
    description: safeText(10, 4000),
    productType: z.enum(PRODUCT_TYPES),
    unitLabel: safeText(1, 40),
    unitsOffered: z.number().int().min(1).max(10_000),
    merchantDisplayName: safeText(1, 80).optional(),
    imageUrl: httpsUrl.optional(),
    fulfilment: z
      .object({
        method: z.enum(FULFILMENT_METHODS),
        details: safeText(10, 2000),
        timeline: safeText(1, 200),
      })
      .strict(),
    merchantTerms: safeText(10, 4000),
    deliveryDisclaimer: z.literal(DELIVERY_DISCLAIMER),
  })
  .strict();

export type OfferMetadata = z.infer<typeof offerMetadataSchema>;

export type CanonicalOffer = { canonicalJson: string; offerHash: Hex; metadata: OfferMetadata };

/** Validate, canonicalise and hash. offerHash = keccak256(UTF-8(canonicalJson)). */
export function commitOffer(input: unknown): CanonicalOffer {
  const metadata = offerMetadataSchema.parse(input);
  // Drop undefined optionals so equivalent inputs canonicalise identically.
  const clean = JSON.parse(JSON.stringify(metadata)) as OfferMetadata;
  const canonicalJson = canonicalize(clean);
  if (new TextEncoder().encode(canonicalJson).length > MAX_METADATA_BYTES) {
    throw new Error(`metadata exceeds ${MAX_METADATA_BYTES} bytes`);
  }
  return { canonicalJson, offerHash: hashCanonical(canonicalJson), metadata: clean };
}

export function hashCanonical(canonicalJson: string): Hex {
  return keccak256(stringToBytes(canonicalJson));
}

export type IntegrityResult =
  | { status: "VERIFIED"; metadata: OfferMetadata }
  | { status: "METADATA_MISSING" }
  | { status: "METADATA_HASH_MISMATCH"; computedHash: Hex }
  | { status: "METADATA_INVALID"; reason: string };

/**
 * Verify stored canonical JSON text against the contract's offerHash. The on-chain hash is the only
 * authority; any mismatch or schema failure must be shown to users as an integrity warning.
 */
export function verifyOfferIntegrity(canonicalJson: string | null | undefined, onChainHash: Hex): IntegrityResult {
  if (!canonicalJson) return { status: "METADATA_MISSING" };
  const computedHash = hashCanonical(canonicalJson);
  if (computedHash.toLowerCase() !== onChainHash.toLowerCase()) return { status: "METADATA_HASH_MISMATCH", computedHash };
  try {
    const parsed = parseCanonical(canonicalJson);
    const metadata = offerMetadataSchema.parse(parsed);
    return { status: "VERIFIED", metadata };
  } catch (e) {
    return { status: "METADATA_INVALID", reason: e instanceof Error ? e.message : "invalid" };
  }
}
