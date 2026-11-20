import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(here, "../../database/migrations"));
  return {
    plugins: [
      cloudflareTest({
        main: "./src/index.ts",
        miniflare: {
          compatibilityDate: "2026-11-01",
          compatibilityFlags: ["nodejs_compat"],
          d1Databases: ["DB"],
          bindings: {
            TEST_MIGRATIONS: migrations,
            ENVIRONMENT: "test",
            QIE_CHAIN_ID: "1983",
            QIE_RPC_URL: "https://rpc.invalid/",
            COTALLY_CONTRACT_ADDRESS: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
            COTALLY_DEPLOYMENT_BLOCK: "100",
            ALLOWED_FRONTEND_ORIGIN: "https://app.cotally.test,http://localhost:3000",
            INDEXER_BLOCK_BATCH_SIZE: "1000",
            INDEXER_CONFIRMATIONS: "2",
            INDEXER_MAX_RECEIPTS: "5",
            INDEXER_STALE_SECONDS: "600",
            RATE_LIMIT_SALT: "test-salt",
          },
        },
      }),
    ],
    test: {
      setupFiles: ["./test/apply-migrations.ts"],
    },
  };
});
