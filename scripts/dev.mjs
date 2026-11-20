// npm run dev — local full stack: Hardhat node (8545) + contracts + local D1/Worker API (8787) + Next.js dev (3000).
// Ctrl+C stops everything. No external accounts or keys required.
import { spawnSync } from "node:child_process";
import { r, npxCmd, npmCmd, isWin, rpcAlive, startProcess, waitFor, log } from "./lib/common.mjs";
import { deployLocal } from "./deploy-local.mjs";

const children = [];
const stop = () => { children.forEach((c) => c.kill()); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

const rpcUrl = "http://127.0.0.1:8545";
if ((await rpcAlive(rpcUrl).catch(() => null)) !== 31337) {
  children.push(startProcess("chain", npxCmd, ["hardhat", "node", "--port", "8545"], { cwd: r("packages/contracts"), quiet: true }));
  await waitFor(() => rpcAlive(rpcUrl).then((id) => id === 31337), { timeoutMs: 90_000, label: "hardhat node" });
}
const dep = await deployLocal({ rpcUrl });
spawnSync(npxCmd, ["wrangler", "d1", "migrations", "apply", "cotally-local", "--local", "--env", "local"], { cwd: r("apps/api"), stdio: "inherit", shell: isWin, env: { ...process.env, CI: "1" } });
children.push(startProcess("api", npxCmd, ["wrangler", "dev", "--env", "local", "--port", "8787", "--test-scheduled", "--var", `COTALLY_CONTRACT_ADDRESS:${dep.contractAddress}`], { cwd: r("apps/api") }));
children.push(startProcess("web", npmCmd, ["run", "dev", "--workspace=apps/web"], { cwd: r() }));
log(`\nCOTALLY local stack:\n  web   http://localhost:3000\n  api   http://127.0.0.1:8787/api/v1/health  (trigger indexer: curl "http://127.0.0.1:8787/__scheduled")\n  chain ${rpcUrl} (chain 31337)\nImport a Hardhat dev key into a browser wallet and add network 31337 to transact. Ctrl+C to stop.`);
await new Promise(() => {});
