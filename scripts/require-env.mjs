// Usage: node scripts/require-env.mjs VAR1 VAR2 — exits non-zero naming missing variables (values never printed).
import { loadEnvFile } from "./lib/common.mjs";
await loadEnvFile();
const missing = process.argv.slice(2).filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(", ")}. Add them to .env (never commit it).`);
  process.exit(2);
}
