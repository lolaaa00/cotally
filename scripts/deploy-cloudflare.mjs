// npm run deploy:api | deploy:pages — deploy non-financial infrastructure to Cloudflare (Workers, D1, Pages; free tier).
// Auth: CLOUDFLARE_API_TOKEN (+ CLOUDFLARE_ACCOUNT_ID), or an existing `wrangler login` session on this machine.
// Environment is explicit: COTALLY_ENV=production (QIE Mainnet 1990) or COTALLY_ENV=testnet. Nothing defaults silently.
// Production needs a receipt-verified Mainnet manifest. Public checkout is enabled only when the canary is PASS and
// docs/decisions/public-checkout.json is APPROVED in the owner's words; before that the site is a read-only preview.
// Flags: --create-d1   create the D1 database if it does not exist (only with owner approval).
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import { loadEnvFile, readJson, r, npxCmd, npmCmd, isWin, writeJson, log, fail, gitCommit } from "./lib/common.mjs";
import { productionConnectSrc, withConnectSrc } from "./lib/csp.mjs";

await loadEnvFile();
const target = process.argv[2];
if (!["api", "pages"].includes(target)) fail("usage: COTALLY_ENV=production|testnet node scripts/deploy-cloudflare.mjs api|pages [--create-d1]");
const envName = process.env.COTALLY_ENV;
if (!["production", "testnet"].includes(envName ?? "")) fail("Set COTALLY_ENV=production (QIE Mainnet) or COTALLY_ENV=testnet explicitly.");
const production = envName === "production";

const capture = (cmd, args, cwd, env = {}) => spawnSync(cmd, args, { cwd, shell: isWin, encoding: "utf8", env: { ...process.env, ...env } });
const run = (cmd, args, cwd, env = {}, input) => {
  const res = spawnSync(cmd, args, { cwd, shell: isWin, encoding: "utf8", input, env: { ...process.env, ...env }, stdio: [input === undefined ? "inherit" : "pipe", "pipe", "pipe"] });
  process.stdout.write(res.stdout ?? "");
  process.stderr.write(res.stderr ?? "");
  if (res.status !== 0) fail(`${cmd} ${args.filter((a) => !a.startsWith("--var")).slice(0, 4).join(" ")} failed`);
  return `${res.stdout ?? ""}\n${res.stderr ?? ""}`;
};

const tokenAuth = Boolean(process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID);
const oauth = tokenAuth ? false : /You are logged in/i.test(capture(npxCmd, ["wrangler", "whoami"], r("apps/api")).stdout ?? "");
if (!tokenAuth && !oauth) {
  await writeJson(`evidence/cloudflare/${target}-deploy.json`, { status: "BLOCKED", missing: ["CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID, or `npx wrangler login`"], resumeCommand: `COTALLY_ENV=${envName} npm run deploy:${target}`, recordedAt: new Date().toISOString() });
  fail("BLOCKED: no Cloudflare credentials (values are never printed). Run `npx wrangler login` or set a scoped API token.");
}

const manifest = await readJson(`packages/chain/deployments/${production ? "mainnet" : "testnet"}.json`);
if (production && (manifest?.status !== "DEPLOYED" || manifest.chainId !== 1990 || !manifest.contractAddress)) fail("Refusing production deploy: no receipt-verified QIE Mainnet deployment in packages/chain/deployments/mainnet.json.");
const checkoutDecision = await readJson("docs/decisions/public-checkout.json");
// Reviewer condition: public checkout needs the canary PASS and a separate owner approval of the remaining risks.
const checkoutEnabled = production && manifest.canary === "PASS" && checkoutDecision?.status === "APPROVED" && Boolean(checkoutDecision.ownerWords);
const { sha, dirty } = gitCommit();
if (production && dirty) fail("Refusing production deploy from a dirty working tree.");

if (target === "api") {
  const dbName = production ? "cotally-mainnet" : "cotally-testnet";
  let dbId = process.env.CLOUDFLARE_D1_DATABASE_ID;
  if (!dbId) {
    const list = capture(npxCmd, ["wrangler", "d1", "list", "--json"], r("apps/api"));
    try { dbId = JSON.parse(list.stdout).find((d) => d.name === dbName)?.uuid; } catch { /* fall through */ }
  }
  if (!dbId) {
    if (!process.argv.includes("--create-d1")) fail(`D1 database ${dbName} not found. With owner approval, rerun with --create-d1 (free tier).`);
    const out = run(npxCmd, ["wrangler", "d1", "create", dbName], r("apps/api"));
    dbId = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/.exec(out)?.[1];
    if (!dbId) fail("Could not read the new D1 database id from wrangler output.");
  }
  // Inject the real D1 id into a temporary config (the committed wrangler.jsonc keeps a placeholder).
  const cfgPath = r("apps/api/wrangler.jsonc");
  const original = await readFile(cfgPath, "utf8");
  let url = null;
  try {
    await writeFile(cfgPath, original.replace(new RegExp(`("database_name": "${dbName}", "database_id": ")[^"]+`), `$1${dbId}`));
    run(npxCmd, ["wrangler", "d1", "migrations", "apply", dbName, "--remote", "--env", envName], r("apps/api"), { CI: "1" });
    const vars = manifest?.status === "DEPLOYED" ? ["--var", `COTALLY_CONTRACT_ADDRESS:${manifest.contractAddress}`, "--var", `COTALLY_DEPLOYMENT_BLOCK:${manifest.deploymentBlock}`] : [];
    if (process.env.ALLOWED_FRONTEND_ORIGIN) vars.push("--var", `ALLOWED_FRONTEND_ORIGIN:${process.env.ALLOWED_FRONTEND_ORIGIN}`);
    const out = run(npxCmd, ["wrangler", "deploy", "--env", envName, ...vars], r("apps/api"));
    url = /(https:\/\/[a-z0-9.-]+\.workers\.dev)/i.exec(out)?.[1] ?? null;
    // Per-deployment rate-limit salt as a Worker secret (random; never printed or stored locally).
    run(npxCmd, ["wrangler", "secret", "put", "RATE_LIMIT_SALT", "--env", envName], r("apps/api"), {}, randomBytes(32).toString("hex"));
  } finally {
    await writeFile(cfgPath, original);
  }
  let health = null;
  if (url) { try { const res = await fetch(`${url}/api/v1/health`, { signal: AbortSignal.timeout(20_000) }); health = { http: res.status, body: (await res.text()).slice(0, 400) }; } catch (e) { health = { error: e.message }; } }
  await writeJson("evidence/cloudflare/api-deploy.json", { status: url ? "DEPLOYED" : "UNKNOWN_URL", env: envName, url, health, d1: dbName, contract: manifest?.contractAddress ?? null, sourceCommit: sha, deployedAt: new Date().toISOString(), note: "Set NEXT_PUBLIC_API_BASE_URL to this URL (no /api/v1 suffix) before deploying Pages." });
  log(`API ${url ?? "(URL not found in wrangler output)"} health: ${JSON.stringify(health)}`);
} else {
  if (production && !process.env.NEXT_PUBLIC_API_BASE_URL) log("WARNING: NEXT_PUBLIC_API_BASE_URL is empty; the site will read the chain directly and show descriptions as unavailable.");
  const env = {
    NEXT_PUBLIC_DEFAULT_CHAIN_ID: production ? "1990" : "1983",
    NEXT_PUBLIC_ENABLE_TESTNET: production ? "false" : "true",
    NEXT_PUBLIC_ENABLE_LOCAL_CHAIN: "false",
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL ?? "",
    NEXT_PUBLIC_MAINNET_CHECKOUT_ENABLED: checkoutEnabled ? "true" : "false",
  };
  // Next.js loads apps/web/.env.local (local dev chain settings written by deploy-local). Keep it out of production builds.
  const envLocal = r("apps/web/.env.local");
  const parked = `${envLocal}.parked-by-deploy`;
  const hasEnvLocal = production && (await readFile(envLocal, "utf8").then(() => true, () => false));
  if (hasEnvLocal) await rename(envLocal, parked);
  try {
    run(npmCmd, ["run", "build", "--workspace=apps/web"], r(), env);
  } finally {
    if (hasEnvLocal) await rename(parked, envLocal);
  }
  if (production) {
    // Production CSP: connect-src lists the exact RPC and API origins this build uses (no wildcards, no local endpoints).
    const headersPath = r("apps/web/out/_headers");
    const headers = await readFile(headersPath, "utf8");
    const connectSrc = productionConnectSrc({ apiBaseUrl: env.NEXT_PUBLIC_API_BASE_URL, mainnetRpcUrl: process.env.NEXT_PUBLIC_MAINNET_RPC_URL, testnet: env.NEXT_PUBLIC_ENABLE_TESTNET === "true" });
    await writeFile(headersPath, withConnectSrc(headers, connectSrc));
    log(`Production connect-src: ${connectSrc}`);
    // The static bundle must not carry local deployment values, keys or local endpoints in its CSP.
    const local = await readJson("evidence/local/deployment.json");
    const needles = ["PRIVATE_KEY", "localhost:8787", ...[local?.contractAddress, local?.paymentToken].filter(Boolean).map((a) => a.toLowerCase().slice(2))];
    const leaks = needles.filter((n) => capture("grep", ["-rliF", n, "apps/web/out"], r()).stdout.trim());
    if ((await readFile(headersPath, "utf8")).includes("127.0.0.1")) leaks.push("127.0.0.1 in _headers");
    if (leaks.length) fail(`Production bundle contains local/test configuration: ${leaks.join(", ")}`);
  }
  const project = process.env.CLOUDFLARE_PAGES_PROJECT || "cotally";
  const projects = capture(npxCmd, ["wrangler", "pages", "project", "list", "--json"], r()).stdout;
  let exists = false;
  try { exists = JSON.parse(projects).some((p) => (p["Project Name"] ?? p.name) === project); } catch { exists = projects.includes(project); }
  // --force creates a classic Pages project; without it wrangler 4.16x tries to delegate to Workers and fails in a monorepo root.
  if (!exists) run(npxCmd, ["wrangler", "pages", "project", "create", project, "--production-branch", "main", "--force"], r());
  const out = run(npxCmd, ["wrangler", "pages", "deploy", "apps/web/out", "--project-name", project, "--branch", production ? "main" : "testnet", "--commit-hash", sha ?? "unknown", "--commit-dirty", String(Boolean(dirty))], r());
  const url = /(https:\/\/[a-z0-9.-]+\.pages\.dev)/i.exec(out)?.[1] ?? null;
  let probe = null;
  if (url) { try { const res = await fetch(url, { signal: AbortSignal.timeout(20_000) }); probe = { http: res.status }; } catch (e) { probe = { error: e.message }; } }
  await writeJson("evidence/cloudflare/pages-deploy.json", { status: url ? "DEPLOYED" : "UNKNOWN_URL", env: envName, url, productionUrl: `https://${project}.pages.dev`, probe, checkoutEnabled, contract: manifest?.contractAddress ?? null, sourceCommit: sha, deployedAt: new Date().toISOString() });
  log(`Pages ${url ?? "(URL not found)"} — checkout ${checkoutEnabled ? "ENABLED" : "disabled (read-only Mainnet preview until the canary passes)"}`);
}
