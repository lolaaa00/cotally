import { z } from "zod";

export const API_ERROR_CODES = [
  "BAD_REQUEST",
  "NOT_FOUND",
  "RATE_LIMITED",
  "PAYLOAD_TOO_LARGE",
  "FORBIDDEN_ORIGIN",
  "AUTH_CHALLENGE_INVALID",
  "SIGNER_MISMATCH",
  "METADATA_MISSING",
  "METADATA_HASH_MISMATCH",
  "METADATA_CONFLICT",
  "UNKNOWN_ORDER",
  "CHAIN_PROOF_FAILED",
  "RPC_UNAVAILABLE",
  "INDEXER_STALE",
  "INDEXER_UNAVAILABLE",
  "REORG_RECONCILIATION",
  "DATABASE_UNAVAILABLE",
  "INTERNAL",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type ApiError = { code: ApiErrorCode; message: string; retriable: boolean };
export type ApiEnvelope<T> = { data: T | null; error: ApiError | null; meta?: Record<string, unknown> };

export const hexAddress = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "invalid address");
export const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, "invalid 32-byte hex");
export const chainIdSchema = z.coerce.number().int().refine((n) => n === 1983 || n === 1990 || n === 31337, "unsupported chain");
export const orderIdSchema = z.string().regex(/^[1-9][0-9]{0,30}$/, "invalid order id");

export const challengeRequestSchema = z.object({
  address: hexAddress,
  chainId: chainIdSchema,
  action: z.enum(["offer.metadata.submit", "merchant.profile.update"]),
  subject: z.string().min(1).max(100),
});

export const metadataSubmitSchema = z.object({
  canonicalJson: z.string().min(2).max(16 * 1024),
  offerHash: hex32,
  address: hexAddress,
  chainId: chainIdSchema,
  nonce: z.string().regex(/^[A-Za-z0-9]{16,64}$/),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
});

export const linkOfferSchema = z.object({
  chainId: chainIdSchema,
  contractAddress: hexAddress,
  txHash: hex32,
});

export const merchantProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80),
    bio: z.string().trim().max(500).default(""),
    website: z
      .string()
      .max(200)
      .refine((s) => s === "" || /^https:\/\/[^\s]+$/.test(s), "website must be https://")
      .default(""),
    contact: z.string().trim().max(120).default(""),
  })
  .strict();

export const profileUpdateSchema = z.object({
  profile: merchantProfileSchema,
  chainId: chainIdSchema,
  nonce: z.string().regex(/^[A-Za-z0-9]{16,64}$/),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
});

export const feedbackSchema = z
  .object({
    category: z.enum(["bug", "merchant_interest", "buyer_experience", "other"]),
    message: z.string().trim().min(5).max(2000),
    chainId: chainIdSchema.optional(),
    orderId: orderIdSchema.optional(),
    contact: z.string().trim().max(120).optional(),
  })
  .strict();
