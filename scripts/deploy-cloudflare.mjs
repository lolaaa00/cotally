// npm run deploy:api | deploy:pages — deploy non-financial infrastructure to Cloudflare Free.
// Requires CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (and CLOUDFLARE_D1_DATABASE_ID for the API).
// Builds are always Testnet-configured unless COTALLY_ENV=production AND a verified Mainnet manifest exists.
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { loadEnvFile, readJson, r, npxCmd, npmCmd, isWin, writeJson, log, fail } from "./lib/common.mjs";

await loadEnvFile();
const target = process.argv[2];
const envName = process.env.COTALLY_ENV === "production" ? "production" : "testnet";
const missing = ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", ...(target === "api" ? ["CLOUDFLARE_D1_DATABASE_ID"] : [])].filter((k) => !process.env[k]);
if (missing.length) {
  await writeJson(`evidence/cloudflare/${target}-deploy.json`, { status: "BLOCKED", missing, resumeCommand: `npm run deploy:${target}`, recordedAt: new Date().toISOString() });
  log(`BLOCKED: missing ${missing.join(", ")} (values are never printed). See DEPLOYMENT.md §Cloudflare.`);
  process.exit(2);
}
const manifest = await readJson(`packages/chain/deployments/${envName === "production" ? "mainnet" : "testnet"}.json`);
if (envName === "production" && (manifest?.status !== "DEPLOYED" || manifest?.canary !== "PASS")) fail("Refusing production deploy: Mainnet contract not deployed and canary not PASS.");
const run = (cmd, args, cwd, env = {}) => {
  const res = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: isWin, env: { ...process.env, ...env } });
  if (res.status !== 0) fail(`${cmd} ${args.join(" ")} failed`);
};

if (target === "api") {
  // Inject the real D1 id into a temporary config (the committed wrangler.jsonc keeps a placeholder).
  const cfgPath = r("apps/api/wrangler.jsonc");
  const original = await readFile(cfgPath, "utf8");
  const dbName = envName === "production" ? "cotally-mainnet" : "cotally-testnet";
  try {
    await writeFile(cfgPath, original.replace(new RegExp(`("database_name": "${dbName}", "database_id": ")[^"]+`), `$1${process.env.CLOUDFLARE_D1_DATABASE_ID}`));
    run(npxCmd, ["wrangler", "d1", "migrations", "apply", dbName, "--remote", "--env", envName], r("apps/api"));
    const vars = manifest?.status === "DEPLOYED" ? ["--var", `COTALLY_CONTRACT_ADDRESS:${manifest.contractAddress}`, "--var", `COTALLY_DEPLOYMENT_BLOCK:${manifest.deploymentBlock}`] : [];
    if (process.env.ALLOWED_FRONTEND_ORIGIN) vars.push("--var", `ALLOWED_FRONTEND_ORIGIN:${process.env.ALLOWED_FRONTEND_ORIGIN}`);
    run(npxCmd, ["wrangler", "deploy", "--env", envName, ...vars], r("apps/api"));
  } finally {
    await writeFile(cfgPath, original);
  }
  await writeJson("evidence/cloudflare/api-deploy.json", { status: "DEPLOYED", env: envName, contract: manifest?.contractAddress ?? null, deployedAt: new Date().toISOString(), note: "Record the workers.dev URL printed above in DEPLOYMENT.md and set NEXT_PUBLIC_API_BASE_URL." });
} else if (target === "pages") {
  const env = {
    NEXT_PUBLIC_DEFAULT_CHAIN_ID: envName === "production" ? "1990" : "1983",
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL ?? "",
    NEXT_PUBLIC_MAINNET_CHECKOUT_ENABLED: envName === "production" ? "true" : "false",
  };
  run(npmCmd, ["run", "build", "--workspace=apps/web"], r(), env);
  run(npxCmd, ["wrangler", "pages", "deploy", "apps/web/out", "--project-name", process.env.CLOUDFLARE_PAGES_PROJECT ?? "cotally", "--branch", envName === "production" ? "main" : "testnet"], r());
  await writeJson("evidence/cloudflare/pages-deploy.json", { status: "DEPLOYED", env: envName, deployedAt: new Date().toISOString() });
} else {
  fail("usage: node scripts/deploy-cloudflare.mjs api|pages");
}
