// npm run setup:check — environment readiness without printing secret values.
import { execFileSync, spawnSync } from "node:child_process";
import { loadEnvFile, exists, r, rpcAlive, writeJson, log, isWin, npxCmd } from "./lib/common.mjs";

await loadEnvFile();
const checks = [];
const add = (id, status, detail, fix) => checks.push({ id, status, detail, ...(fix ? { fix } : {}) });
const [maj, min] = process.versions.node.split(".").map(Number);
add("node", maj > 22 || (maj === 22 && min >= 13) ? "PASS" : "FAIL", `Node ${process.versions.node}`, "Install Node.js >= 22.13.0 (e.g. nvm install 22)");
const npmV = spawnSync(isWin ? "npm.cmd" : "npm", ["--version"], { encoding: "utf8", shell: isWin }).stdout.trim();
add("npm", Number(npmV.split(".")[0]) >= 10 ? "PASS" : "FAIL", `npm ${npmV} (dependency changes: use npx npm@11 install — npm 10.9 has a peer-resolution crash on this tree; npm ci works on 10)`);
try {
  add("git", "PASS", execFileSync("git", ["--version"], { encoding: "utf8" }).trim());
} catch {
  add("git", "FAIL", "git not found");
}
add("lockfile", (await exists(r("package-lock.json"))) ? "PASS" : "FAIL", "package-lock.json present (use npm ci)");
add("contract-artifacts", (await exists(r("packages/contracts/artifacts/contracts/CotallyOrders.sol/CotallyOrders.json"))) ? "PASS" : "WARN", "compiled artifacts", "npm run build --workspace=packages/contracts");
add("package-builds", (await exists(r("packages/chain/dist/index.js"))) && (await exists(r("packages/shared/dist/index.js"))) ? "PASS" : "WARN", "shared/chain dist", "npm run build");
add("env-file", (await exists(r(".env"))) ? "PASS" : "INFO", ".env (local only, never committed)", "npm run setup:env");
const secretPresent = (k) => (process.env[k] ? "present (value hidden)" : "absent");
add("testnet-signer", process.env.QIE_TESTNET_DEPLOYER_PRIVATE_KEY ? "PASS" : "BLOCKED", `QIE_TESTNET_DEPLOYER_PRIVATE_KEY ${secretPresent("QIE_TESTNET_DEPLOYER_PRIVATE_KEY")}`, "Create a dedicated Testnet-only wallet, put its key in .env, fund it at https://www.qie.digital/faucet");
add("cloudflare", process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID ? "PASS" : "BLOCKED", `CLOUDFLARE_API_TOKEN ${secretPresent("CLOUDFLARE_API_TOKEN")}, CLOUDFLARE_ACCOUNT_ID ${secretPresent("CLOUDFLARE_ACCOUNT_ID")}`, "Create a scoped API token (Workers, D1, Pages edit) in the Cloudflare dashboard");
for (const [id, url, chain] of [["testnet-rpc", process.env.QIE_TESTNET_RPC_URL || "https://rpc1testnet.qie.digital/", 1983], ["mainnet-rpc", process.env.QIE_MAINNET_RPC_URL || "https://rpc1mainnet.qie.digital/", 1990]]) {
  const got = await rpcAlive(url).catch((e) => e.cause?.code ?? e.message);
  add(id, got === chain ? "PASS" : "FAIL", `${url} → ${typeof got === "number" ? `chain ${got}` : got}`, "Check connectivity or set an alternative official QIE RPC URL");
}
const slither = spawnSync(process.env.SLITHER_BIN || "slither", ["--version"], { encoding: "utf8", shell: isWin });
add("slither", slither.status === 0 ? "PASS" : "INFO", slither.status === 0 ? `slither ${slither.stdout.trim()}` : "not installed locally (runs in Ubuntu CI)", "pip install slither-analyzer solc-select && solc-select install 0.8.28");
const pw = spawnSync(npxCmd, ["playwright", "--version"], { encoding: "utf8", shell: isWin });
add("playwright", pw.status === 0 ? "PASS" : "WARN", pw.stdout.trim() || "unavailable", "npx playwright install chromium");
await writeJson("evidence/local/environment-readiness.json", { generatedAt: new Date().toISOString(), platform: `${process.platform}-${process.arch}`, checks });
for (const c of checks) log(`${c.status.padEnd(8)} ${c.id.padEnd(20)} ${c.detail}${c.status !== "PASS" && c.fix ? `\n${" ".repeat(30)}→ ${c.fix}` : ""}`);
process.exit(checks.some((c) => c.status === "FAIL") ? 1 : 0);
