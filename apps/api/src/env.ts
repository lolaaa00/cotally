import { z } from "zod";

export type Bindings = {
  DB: D1Database;
  ENVIRONMENT: string;
  QIE_CHAIN_ID: string;
  QIE_RPC_URL: string;
  COTALLY_CONTRACT_ADDRESS: string;
  COTALLY_DEPLOYMENT_BLOCK: string;
  ALLOWED_FRONTEND_ORIGIN: string;
  /** Optional comma-separated exact https origins allowed to read (GET) only, e.g. a Pages preview. Never allowed to write. */
  READONLY_FRONTEND_ORIGINS?: string;
  INDEXER_BLOCK_BATCH_SIZE?: string;
  INDEXER_CONFIRMATIONS?: string;
  INDEXER_MAX_RECEIPTS?: string;
  INDEXER_STALE_SECONDS?: string;
  RATE_LIMIT_SALT?: string;
};

const addressOrEmpty = z.union([z.literal(""), z.string().regex(/^0x[0-9a-fA-F]{40}$/)]);

const configSchema = z.object({
  environment: z.enum(["local", "testnet", "production", "test"]),
  chainId: z.coerce.number().int().refine((n) => [1983, 1990, 31337].includes(n), "QIE_CHAIN_ID must be 1983, 1990 or 31337"),
  rpcUrl: z.string().url().refine((u) => u.startsWith("https://") || u.startsWith("http://127.0.0.1") || u.startsWith("http://localhost"), "RPC must be https"),
  contractAddress: addressOrEmpty,
  deploymentBlock: z.coerce.number().int().min(0),
  allowedOrigins: z.array(z.string().url()).min(1),
  readOnlyOrigins: z.array(
    z.string().url().refine((o) => {
      try {
        const u = new URL(o);
        return u.protocol === "https:" && !o.includes("*") && u.origin === o;
      } catch {
        return false;
      }
    }, "READONLY_FRONTEND_ORIGINS entries must be exact https origins (no wildcard, path or trailing slash)"),
  ),
  batchSize: z.coerce.number().int().min(10).max(10_000), // QIE RPC rejects ranges > 10,000 blocks (probed 2026-11-20)
  confirmations: z.coerce.number().int().min(0).max(1000),
  maxReceipts: z.coerce.number().int().min(1).max(25), // Workers Free: 50 subrequests per invocation
  staleSeconds: z.coerce.number().int().min(60),
  rateLimitSalt: z.string(),
});

export type Config = z.infer<typeof configSchema> & { indexerEnabled: boolean };

export class ConfigError extends Error {}

/** Fail-fast configuration validation. Messages name the variable but never echo secret values. */
export function loadConfig(env: Bindings): Config {
  const parsed = configSchema.safeParse({
    environment: env.ENVIRONMENT,
    chainId: env.QIE_CHAIN_ID,
    rpcUrl: env.QIE_RPC_URL,
    contractAddress: (env.COTALLY_CONTRACT_ADDRESS ?? "").trim(),
    deploymentBlock: env.COTALLY_DEPLOYMENT_BLOCK ?? "0",
    allowedOrigins: (env.ALLOWED_FRONTEND_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    readOnlyOrigins: (env.READONLY_FRONTEND_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    batchSize: env.INDEXER_BLOCK_BATCH_SIZE ?? "2000",
    confirmations: env.INDEXER_CONFIRMATIONS ?? "2",
    maxReceipts: env.INDEXER_MAX_RECEIPTS ?? "20",
    staleSeconds: env.INDEXER_STALE_SECONDS ?? "600",
    rateLimitSalt: env.RATE_LIMIT_SALT ?? "cotally-default-salt",
  });
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new ConfigError(`Invalid Worker configuration: ${fields}`);
  }
  const c = parsed.data;
  if (c.environment === "production" && c.chainId !== 1990) throw new ConfigError("production environment must use QIE Mainnet (1990)");
  if (c.environment === "testnet" && c.chainId !== 1983) throw new ConfigError("testnet environment must use QIE Testnet (1983)");
  return { ...c, contractAddress: c.contractAddress.toLowerCase(), indexerEnabled: c.contractAddress !== "" };
}
