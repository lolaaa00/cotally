// npm run smoke:testnet — real QIE Testnet lifecycle (T-01..T-04) with several wallets.
// Waits real chain time (~3–5 minutes). Every success = status-1 receipt + post-state/balance check.
import { formatEther, parseEther } from "viem";
import { loadEnvFile, readJson, writeJson, log, fail, gitCommit } from "./lib/common.mjs";
import { testnetSigner, deriveKeys, clients, TESTNET_RPC, resolveTestnetRpc } from "./lib/testnet.mjs";
import { makeContext, runLifecycle } from "./lib/lifecycle.mjs";

await loadEnvFile();
await resolveTestnetRpc();
const key = testnetSigner();
const dep = await readJson("packages/chain/deployments/testnet.json");
if (!key || dep?.status !== "DEPLOYED") {
  const missing = [...(!key ? ["QIE_TESTNET_DEPLOYER_PRIVATE_KEY"] : []), ...(dep?.status !== "DEPLOYED" ? ["a receipt-verified Testnet deployment (npm run deploy:testnet)"] : [])];
  await writeJson("evidence/testnet/transactions.json", { status: "BLOCKED", operation: "smoke:testnet", missing, resumeCommand: "npm run deploy:testnet && npm run smoke:testnet", recordedAt: new Date().toISOString() });
  log(`BLOCKED: ${missing.join("; ")}`);
  process.exit(2);
}
const keys = deriveKeys(key);
const { chain, pub, wallet } = clients(key);
if ((await pub.getChainId()) !== 1983) fail("RPC is not QIE Testnet");

// Fund auxiliary wallets with gas and mint test tokens (deployer owns MockQUSDC).
const ctx = await makeContext({ chain, rpcUrl: TESTNET_RPC(), ordersAddress: dep.contractAddress, tokenAddress: dep.paymentToken, keys, timeMode: "wait" });
const gasTopUp = parseEther(process.env.TESTNET_GAS_TOPUP ?? "0.02");
for (const i of [2, 3, 4]) {
  const a = ctx.accounts[i].address;
  const b = await pub.getBalance({ address: a });
  if (b < gasTopUp / 2n) {
    const h = await wallet.sendTransaction({ to: a, value: gasTopUp });
    const rc = await pub.waitForTransactionReceipt({ hash: h });
    if (rc.status !== "success") fail("gas top-up failed");
    ctx.transactions.push({ label: `gas top-up wallet ${i}`, hash: h, blockNumber: rc.blockNumber, status: rc.status });
  }
  const tb = await pub.readContract({ address: dep.paymentToken, abi: ctx.tokenAbi, functionName: "balanceOf", args: [a] });
  if (tb < 2_000_000_000n) {
    const h = await wallet.writeContract({ address: dep.paymentToken, abi: ctx.tokenAbi, functionName: "mint", args: [a, 2_000_000_000n] });
    const rc = await pub.waitForTransactionReceipt({ hash: h });
    if (rc.status !== "success") fail("mint failed");
    ctx.transactions.push({ label: `mint test tokens wallet ${i}`, hash: h, blockNumber: rc.blockNumber, status: rc.status });
  }
}
log(`Wallets: merchant ${ctx.accounts[0].address}, payout ${ctx.accounts[1].address}, buyers ${[2, 3, 4].map((i) => ctx.accounts[i].address).join(", ")}`);

const started = new Date().toISOString();
let results, error;
try {
  results = await runLifecycle(ctx, { windows: { funding: Number(process.env.TESTNET_FUNDING_WINDOW ?? 90), accept: Number(process.env.TESTNET_ACCEPT_WINDOW ?? 90) } });
} catch (e) {
  error = e.message;
}
const failed = ctx.checks.filter((c) => c.status !== "PASS");
const status = error || failed.length ? "FAIL" : "PASS";
const explorer = (h) => `https://testnet.qie.digital/tx/${h}`;
await writeJson("evidence/testnet/transactions.json", {
  status, chainId: 1983, contract: dep.contractAddress, token: dep.paymentToken, sourceCommit: gitCommit().sha, startedAt: started, finishedAt: new Date().toISOString(), error,
  transactions: ctx.transactions.map((t) => ({ ...t, explorer: explorer(t.hash) })),
});
await writeJson("evidence/testnet/balance-reconciliation.json", { status, checks: ctx.checks, results, note: "MockQUSDC test token; not evidence of real QUSDC behaviour." });
const md = [
  "# QIE Testnet lifecycle evidence",
  "",
  `- Status: **${status}**`,
  `- Contract: \`${dep.contractAddress}\` · MockQUSDC: \`${dep.paymentToken}\``,
  `- Run: ${started} → ${new Date().toISOString()} · commit ${gitCommit().sha}`,
  `- Confirmed transactions: ${ctx.transactions.filter((t) => t.status === "success").length}`,
  `- Checks: ${ctx.checks.length - failed.length}/${ctx.checks.length} passed${error ? ` · aborted: ${error}` : ""}`,
  "",
  "| Step | Tx | Block |",
  "|---|---|---|",
  ...ctx.transactions.map((t) => `| ${t.label} | [${t.hash.slice(0, 12)}…](${explorer(t.hash)}) | ${t.blockNumber} |`),
  "",
  "Adversarial checks were evaluated by `eth_call` simulation against live Testnet state (no failing transactions were broadcast).",
  "",
].join("\n");
await (await import("node:fs/promises")).writeFile(new URL("../evidence/testnet/summary.md", import.meta.url), md);
log(`\nTestnet lifecycle ${status}. Deployer balance now ${formatEther(await pub.getBalance({ address: ctx.accounts[0].address }))} QIE`);
process.exit(status === "PASS" ? 0 : 1);
