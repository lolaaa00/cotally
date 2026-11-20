// npm run test:integration — boots an isolated Hardhat node, deploys, and runs the full financial
// lifecycle (success, failed minimum, failed acceptance, adversarial) with real receipts and balance checks.
import { localChain } from "../packages/chain/dist/index.js";
import { HARDHAT_KEYS, npxCmd, r, rpcAlive, startProcess, waitFor, writeJson, log, gitCommit } from "./lib/common.mjs";
import { deployLocal } from "./deploy-local.mjs";
import { makeContext, runLifecycle } from "./lib/lifecycle.mjs";

const PORT = Number(process.env.INTEGRATION_PORT ?? 8546);
const rpcUrl = `http://127.0.0.1:${PORT}`;
const node = startProcess("hardhat", npxCmd, ["hardhat", "node", "--port", String(PORT)], { cwd: r("packages/contracts"), quiet: true });
const started = new Date().toISOString();
let exitCode = 0;
try {
  await waitFor(() => rpcAlive(rpcUrl).then((id) => id === 31337), { timeoutMs: 90_000, label: "local hardhat node" });
  const dep = await deployLocal({ rpcUrl, writeWebEnv: false });
  const ctx = await makeContext({ chain: { ...localChain, rpcUrls: { default: { http: [rpcUrl] } } }, rpcUrl, ordersAddress: dep.contractAddress, tokenAddress: dep.paymentToken, keys: HARDHAT_KEYS, timeMode: "instant" });
  const results = await runLifecycle(ctx);
  const failed = ctx.checks.filter((c) => c.status !== "PASS");
  await writeJson("evidence/local/lifecycle.json", {
    environment: "local-hardhat (chain 31337, simulated clock)",
    note: "Local simulation. Not evidence of QIE Testnet or Mainnet behaviour.",
    sourceCommit: gitCommit().sha,
    startedAt: started,
    finishedAt: new Date().toISOString(),
    deployment: dep,
    status: failed.length ? "FAIL" : "PASS",
    transactions: ctx.transactions,
    checks: ctx.checks,
    results,
  });
  log(`\nLocal lifecycle: ${ctx.checks.length - failed.length}/${ctx.checks.length} checks passed, ${ctx.transactions.length} confirmed transactions.`);
  if (failed.length) exitCode = 1;
} catch (e) {
  console.error(e);
  exitCode = 1;
} finally {
  node.kill();
}
process.exit(exitCode);
