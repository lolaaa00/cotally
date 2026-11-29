// npm run canary:fund — OWNER-RUN. Sends exactly 0.02 QUSDC and 0.05 QIE from the Mainnet deployer to each of the two
// canary buyer wallets in .env. Default is a read-only plan. Broadcasting needs --broadcast and
// CANARY_FUNDING_AUTHORIZATION equal to the printed phrase (it names the sender, both recipients and both amounts).
// Keys are read from .env and never printed. Every transfer is receipt-checked and recorded.
import { createPublicClient, createWalletClient, http, formatEther, formatUnits, parseEther, parseAbi, encodeFunctionData } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { qieMainnet, MAINNET_QUSDC_ADDRESS, erc20Abi } from "../packages/chain/dist/index.js";
import { loadEnvFile, writeJson, log, fail, explicitTxFields } from "./lib/common.mjs";

const transferAbi = parseAbi(["function transfer(address to, uint256 amount) returns (bool)"]);
const QUSDC_EACH = 20_000n; // 0.02 QUSDC (6 decimals)
const QIE_EACH = parseEther("0.05");

await loadEnvFile();
const broadcast = process.argv.includes("--broadcast");
const norm = (k) => (k ? (k.trim().startsWith("0x") ? k.trim() : `0x${k.trim()}`) : "");
const keys = { from: norm(process.env.QIE_MAINNET_DEPLOYER_PRIVATE_KEY), b1: norm(process.env.CANARY_BUYER_1_PRIVATE_KEY), b2: norm(process.env.CANARY_BUYER_2_PRIVATE_KEY) };
for (const [k, v] of Object.entries(keys)) if (!/^0x[0-9a-fA-F]{64}$/.test(v)) fail(`Missing or malformed key for ${k} in .env (value not shown)`);
const from = privateKeyToAccount(keys.from);
const to = [privateKeyToAccount(keys.b1).address, privateKeyToAccount(keys.b2).address];
if (new Set([from.address, ...to]).size !== 3) fail("Sender and both buyers must be different wallets");

const rpc = process.env.QIE_MAINNET_RPC_URL || "https://rpc1mainnet.qie.digital/";
const pub = createPublicClient({ chain: qieMainnet, transport: http(rpc, { timeout: 30_000, retryCount: 3 }) });
if ((await pub.getChainId()) !== 1990) fail("RPC is not QIE Mainnet");
const qusdc = (a) => pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: [a] });
const snap = async () => Object.fromEntries(await Promise.all([["sender", from.address], ["buyer1", to[0]], ["buyer2", to[1]]].map(async ([k, a]) => [k, { address: a, qie: await pub.getBalance({ address: a }), qusdc: await qusdc(a) }])));
const before = await snap();
for (const [k, v] of Object.entries(before)) log(`${k.padEnd(7)} ${v.address}  ${formatEther(v.qie)} QIE  ${formatUnits(v.qusdc, 6)} QUSDC`);

const phrase = `I AUTHORISE COTALLY CANARY FUNDING from=${from.address} buyer1=${to[0]} buyer2=${to[1]} qusdcEach=${QUSDC_EACH} qieWeiEach=${QIE_EACH}`;
const problems = [];
if (before.sender.qusdc < QUSDC_EACH * 2n) problems.push("sender needs 0.04 QUSDC");
if (before.sender.qie < QIE_EACH * 2n + parseEther("0.005")) problems.push("sender needs 0.105 QIE (0.10 to send plus gas)");
if (before.buyer1.qusdc >= QUSDC_EACH && before.buyer2.qusdc >= QUSDC_EACH && before.buyer1.qie >= QIE_EACH && before.buyer2.qie >= QIE_EACH) problems.push("both buyers are already funded; nothing to do");
if (!broadcast) {
  log(problems.length ? `\nNOT READY: ${problems.join("; ")}` : "\nREADY.");
  log(`\nDRY RUN ONLY — nothing was signed. To send 0.02 QUSDC and 0.05 QIE to each buyer, set CANARY_FUNDING_AUTHORIZATION to:\n  ${phrase}\nand run: npm run canary:fund -- --broadcast`);
  process.exit(0);
}
if (problems.length) fail(problems.join("; "));
if (process.env.CANARY_FUNDING_AUTHORIZATION !== phrase) fail(`CANARY_FUNDING_AUTHORIZATION does not match:\n  ${phrase}`);

const wallet = createWalletClient({ account: from, chain: qieMainnet, transport: http(rpc, { timeout: 30_000 }) });
const txs = [];
const record = async (label, hash) => {
  txs.push({ label, hash, status: "SENT" });
  await writeJson("evidence/mainnet/canary-funding.json", { status: "IN_PROGRESS", chainId: 1990, label: "Team-operated canary wallet funding; not customer activity.", before, transactions: txs });
  const rc = await pub.waitForTransactionReceipt({ hash, timeout: 300_000 });
  Object.assign(txs.at(-1), { status: rc.status, block: rc.blockNumber, gasUsed: rc.gasUsed });
  if (rc.status !== "success") fail(`${label} failed: ${hash}`);
  log(`  ✓ ${label} — ${hash} (block ${rc.blockNumber})`);
};
for (const [i, addr] of to.entries()) {
  if ((await qusdc(addr)) < QUSDC_EACH) {
    const est = Object.assign(() => pub.estimateContractGas({ account: from.address, address: MAINNET_QUSDC_ADDRESS, abi: transferAbi, functionName: "transfer", args: [addr, QUSDC_EACH] }), { from: from.address });
    const probe = { to: MAINNET_QUSDC_ADDRESS, data: encodeFunctionData({ abi: transferAbi, functionName: "transfer", args: [addr, QUSDC_EACH] }) };
    await record(`buyer${i + 1} 0.02 QUSDC`, await wallet.writeContract({ address: MAINNET_QUSDC_ADDRESS, abi: transferAbi, functionName: "transfer", args: [addr, QUSDC_EACH], ...(await explicitTxFields(pub, est, probe)) }));
  }
  if ((await pub.getBalance({ address: addr })) < QIE_EACH) {
    const est = Object.assign(() => pub.estimateGas({ account: from.address, to: addr, value: QIE_EACH }), { from: from.address });
    await record(`buyer${i + 1} 0.05 QIE`, await wallet.sendTransaction({ to: addr, value: QIE_EACH, ...(await explicitTxFields(pub, est, { to: addr, value: QIE_EACH })) }));
  }
}
const after = await snap();
const ok = to.every((_, i) => after[`buyer${i + 1}`].qusdc >= QUSDC_EACH && after[`buyer${i + 1}`].qie >= QIE_EACH);
await writeJson("evidence/mainnet/canary-funding.json", { status: ok ? "FUNDED" : "INCOMPLETE", chainId: 1990, label: "Team-operated canary wallet funding; not customer activity.", before, after, transactions: txs, finishedAt: new Date().toISOString() });
log(ok ? "\nBoth buyer wallets funded. Next: npm run canary:mainnet (dry run first)." : "\nFunding incomplete; see evidence/mainnet/canary-funding.json");
process.exit(ok ? 0 : 1);
