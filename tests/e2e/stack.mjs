// Boots the full local stack for Playwright: Hardhat node → contracts → local D1 + Worker API → static web export.
// Writes tests/e2e/.artifacts/stack.json for the specs. Stays alive until killed by Playwright.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { r, npxCmd, npmCmd, isWin, rpcAlive, startProcess, waitFor, log } from "../../scripts/lib/common.mjs";
import { deployLocal } from "../../scripts/deploy-local.mjs";

const RPC_PORT = 8547, API_PORT = 8788, WEB_PORT = 3100;
const rpcUrl = `http://127.0.0.1:${RPC_PORT}`;
const apiUrl = `http://127.0.0.1:${API_PORT}`;
const webOrigin = `http://127.0.0.1:${WEB_PORT}`;
const art = r("tests/e2e/.artifacts");
await rm(art, { recursive: true, force: true });
await mkdir(art, { recursive: true });
const children = [];
const cleanup = () => children.forEach((c) => c.kill());
process.on("SIGTERM", () => { cleanup(); process.exit(0); });
process.on("SIGINT", () => { cleanup(); process.exit(0); });

children.push(startProcess("hardhat", npxCmd, ["hardhat", "node", "--port", String(RPC_PORT)], { cwd: r("packages/contracts"), quiet: true }));
await waitFor(() => rpcAlive(rpcUrl).then((id) => id === 31337), { timeoutMs: 120_000, label: "hardhat node" });
const dep = await deployLocal({ rpcUrl, writeWebEnv: false });

const persist = `${art}/wrangler`;
const mig = spawnSync(npxCmd, ["wrangler", "d1", "migrations", "apply", "cotally-local", "--local", "--env", "local", "--persist-to", persist], { cwd: r("apps/api"), encoding: "utf8", shell: isWin, env: { ...process.env, CI: "1" } });
if (mig.status !== 0) throw new Error(`D1 migration failed: ${mig.stderr || mig.stdout}`);
children.push(
  startProcess("api", npxCmd, [
    "wrangler", "dev", "--env", "local", "--port", String(API_PORT), "--ip", "127.0.0.1", "--persist-to", persist, "--test-scheduled",
    "--var", `COTALLY_CONTRACT_ADDRESS:${dep.contractAddress}`, "--var", `QIE_RPC_URL:${rpcUrl}`, "--var", `ALLOWED_FRONTEND_ORIGIN:${webOrigin}`,
  ], { cwd: r("apps/api"), quiet: true }),
);
await waitFor(async () => (await fetch(`${apiUrl}/api/v1/health`)).ok, { timeoutMs: 120_000, label: "local API" });

if (!process.env.E2E_SKIP_BUILD) {
  const env = {
    ...process.env,
    NEXT_PUBLIC_ENABLE_LOCAL_CHAIN: "true",
    NEXT_PUBLIC_DEFAULT_CHAIN_ID: "31337",
    NEXT_PUBLIC_LOCAL_RPC_URL: rpcUrl,
    NEXT_PUBLIC_LOCAL_ORDERS_ADDRESS: dep.contractAddress,
    NEXT_PUBLIC_LOCAL_TOKEN_ADDRESS: dep.paymentToken,
    NEXT_PUBLIC_API_BASE_URL: apiUrl,
  };
  const b = spawnSync(npmCmd, ["run", "build", "--workspace=apps/web"], { cwd: r(), env, stdio: "inherit", shell: isWin });
  if (b.status !== 0) throw new Error("web build failed");
}
children.push(startProcess("web", process.execPath, [r("scripts/serve-static.mjs"), r("apps/web/out"), String(WEB_PORT)], { quiet: true }));
await waitFor(async () => (await fetch(webOrigin)).ok, { timeoutMs: 30_000, label: "static web" });
await writeFile(`${art}/stack.json`, JSON.stringify({ rpcUrl, apiUrl, webOrigin, ...dep }, null, 2));
log(`E2E stack ready: web ${webOrigin}, api ${apiUrl}, rpc ${rpcUrl}`);
await new Promise(() => {});
