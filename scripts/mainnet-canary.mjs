// npm run canary:mainnet — OWNER-RUN, real-value QIE Mainnet canary against the deployed CotallyOrders.
// Default is a read-only plan. Broadcasting requires --broadcast AND MAINNET_CANARY_AUTHORIZATION equal to the printed
// phrase, which binds the contract, the three wallet addresses and the QUSDC principal ceiling.
//
// Wallets (all project-operated, local .env only, never printed):
//   QIE_MAINNET_DEPLOYER_PRIVATE_KEY   merchant (creates, accepts, receives proceeds as payout address)
//   CANARY_BUYER_1_PRIVATE_KEY         buyer 1
//   CANARY_BUYER_2_PRIVATE_KEY         buyer 2
// Each wallet needs a little native QIE for gas. Buyer 1 needs 0.02 QUSDC and buyer 2 needs 0.02 QUSDC.
//
// Scenarios (amounts in QUSDC):
//   A accepted:          base 0.01, min 1, max 2, tier 2 → 0.008. B1 1 unit, B2 1 unit (sells out). Merchant accepts,
//                        proceeds 0.016 paid to payout, each buyer claims a 0.002 rebate.
//   B failed minimum:    base 0.01, min 2, max 3, tier 3 → 0.009. B1 1 unit. Funding closes; B1 claims a 0.01 refund.
//   C failed acceptance: base 0.01, min 1, max 2, tier 2 → 0.009. B2 1 unit. Merchant never accepts; B2 claims 0.01.
// Every transaction is recorded with its receipt; every balance change is reconciled exactly.
// These are team-operated canary transactions, not customer activity.
import { createPublicClient, createWalletClient, http, decodeEventLog, getAddress, formatUnits, keccak256, toHex, encodeFunctionData } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { qieMainnet, MAINNET_QUSDC_ADDRESS, erc20Abi } from "../packages/chain/dist/index.js";
import { commitOffer, OFFER_SCHEMA_ID, DELIVERY_DISCLAIMER } from "../packages/shared/dist/index.js";
import { loadEnvFile, loadArtifact, readJson, writeJson, log, fail, explicitTxFields } from "./lib/common.mjs";

const Q = (n) => BigInt(Math.round(n * 1e6)); // QUSDC base units (6 decimals); only used for literal constants below
const PRINCIPAL_CEILING = Q(0.04); // most QUSDC that can leave the buyer wallets at any moment
const FUND_WINDOW = 180n; // seconds; contract minimum is 60
const ACCEPT_GAP = 90n; // seconds after funding deadline; contract minimum is 60

await loadEnvFile();
const broadcast = process.argv.includes("--broadcast");
const manifest = await readJson("packages/chain/deployments/mainnet.json");
if (manifest?.status !== "DEPLOYED" || !manifest.contractAddress) fail("No Mainnet deployment recorded. Deploy first (npm run deploy:mainnet).");
if (manifest.canary === "PASS") fail("Canary already PASS for this deployment; refusing to spend again.");
const contract = getAddress(manifest.contractAddress);
const norm = (k) => (k ? (k.trim().startsWith("0x") ? k.trim() : `0x${k.trim()}`) : "");
const keys = { merchant: norm(process.env.QIE_MAINNET_DEPLOYER_PRIVATE_KEY), b1: norm(process.env.CANARY_BUYER_1_PRIVATE_KEY), b2: norm(process.env.CANARY_BUYER_2_PRIVATE_KEY) };
for (const [k, v] of Object.entries(keys)) if (!/^0x[0-9a-fA-F]{64}$/.test(v)) fail(`Missing or malformed key for ${k} in .env (value not shown)`);
if (new Set(Object.values(keys).map((k) => k.toLowerCase())).size !== 3) fail("Merchant and both buyers must be three different wallets");
const acct = Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, privateKeyToAccount(v)]));

const rpc = process.env.QIE_MAINNET_RPC_URL || "https://rpc1mainnet.qie.digital/";
const pub = createPublicClient({ chain: qieMainnet, transport: http(rpc, { timeout: 30_000, retryCount: 3 }) });
if ((await pub.getChainId()) !== 1990) fail("RPC is not QIE Mainnet");
const orders = await loadArtifact("CotallyOrders");
const token = await pub.readContract({ address: contract, abi: orders.abi, functionName: "paymentToken" });
if (getAddress(token) !== getAddress(MAINNET_QUSDC_ADDRESS)) fail("Deployed contract does not use official QUSDC");

const bal = (a) => pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: [a] });
const gas = (a) => pub.getBalance({ address: a });
const snapshot = async () => {
  const s = {};
  for (const [k, a] of Object.entries(acct)) s[k] = { qusdc: await bal(a.address), qie: await gas(a.address) };
  s.contract = { qusdc: await bal(contract) };
  const [balance, liabilities, deficit] = await pub.readContract({ address: contract, abi: orders.abi, functionName: "solvency" });
  s.solvency = { balance, liabilities, deficit };
  return s;
};

const before = await snapshot();
const phrase = `I AUTHORISE COTALLY MAINNET CANARY contract=${contract} merchant=${acct.merchant.address} buyer1=${acct.b1.address} buyer2=${acct.b2.address} maxQUSDC=${PRINCIPAL_CEILING}`;
const plan = {
  contract,
  wallets: Object.fromEntries(Object.entries(acct).map(([k, a]) => [k, a.address])),
  balances: Object.fromEntries(Object.entries(before).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([x, y]) => [x, typeof y === "bigint" ? (x === "qie" ? formatUnits(y, 18) : formatUnits(y, 6)) : y]))])),
  needs: { b1: "0.02 QUSDC + gas", b2: "0.02 QUSDC + gas", merchant: "gas only" },
};
log(JSON.stringify(plan, null, 2));
const short = [];
if (before.b1.qusdc < Q(0.02)) short.push("buyer1 needs 0.02 QUSDC");
if (before.b2.qusdc < Q(0.02)) short.push("buyer2 needs 0.02 QUSDC");
for (const k of ["merchant", "b1", "b2"]) if (before[k].qie < 10n ** 15n) short.push(`${k} needs at least 0.001 QIE for gas`);
if (before.solvency.deficit > 0n) short.push("contract reports a deficit; canary refused");
if (!broadcast) {
  log(short.length ? `\nNOT READY: ${short.join("; ")}` : "\nREADY.");
  log(`\nDRY RUN ONLY — nothing was signed. To run the canary, set MAINNET_CANARY_AUTHORIZATION to:\n  ${phrase}\nand run: npm run canary:mainnet -- --broadcast`);
  process.exit(0);
}
if (short.length) fail(`Not ready: ${short.join("; ")}`);
if (process.env.MAINNET_CANARY_AUTHORIZATION !== phrase) fail(`MAINNET_CANARY_AUTHORIZATION does not match:\n  ${phrase}`);

const wallets = Object.fromEntries(Object.entries(acct).map(([k, a]) => [k, createWalletClient({ account: a, chain: qieMainnet, transport: http(rpc, { timeout: 30_000 }) })]));
const txs = [];
const evidencePath = "evidence/mainnet/canary.json";
const save = (extra = {}) => writeJson(evidencePath, { status: "IN_PROGRESS", chainId: 1990, contract, label: "Team-operated canary wallets; not customer activity.", wallets: plan.wallets, before, transactions: txs, ...extra });

async function send(label, who, address, abi, functionName, args) {
  const { request } = await pub.simulateContract({ account: acct[who], address, abi, functionName, args });
  const estimate = Object.assign(() => pub.estimateContractGas({ account: acct[who].address, address, abi, functionName, args }), { from: acct[who].address });
  const probe = { to: address, data: encodeFunctionData({ abi, functionName, args }) };
  const hash = await wallets[who].writeContract({ ...request, ...(await explicitTxFields(pub, estimate, probe)) });
  txs.push({ label, who, from: acct[who].address, functionName, hash, status: "SENT" });
  await save();
  const rc = await pub.waitForTransactionReceipt({ hash, timeout: 300_000 });
  const rec = txs.at(-1);
  Object.assign(rec, { status: rc.status, block: rc.blockNumber, gasUsed: rc.gasUsed, effectiveGasPrice: rc.effectiveGasPrice });
  rec.events = rc.logs.filter((l) => getAddress(l.address) === contract).map((l) => { try { const d = decodeEventLog({ abi: orders.abi, data: l.data, topics: l.topics }); return { event: d.eventName, args: d.args }; } catch { return null; } }).filter(Boolean);
  await save();
  if (rc.status !== "success") throw new Error(`${label} failed: ${hash}`);
  log(`  ✓ ${label} — ${hash} (block ${rc.blockNumber})`);
  return rc;
}
const C = (who, fn, args, label) => send(label, who, contract, orders.abi, fn, args);
const approve = (who, amount, label) => send(label, who, MAINNET_QUSDC_ADDRESS, erc20Abi, "approve", [contract, amount]);
const chainNow = async () => (await pub.getBlock()).timestamp;
const waitUntil = async (ts) => { while ((await chainNow()) <= ts) await new Promise((r) => setTimeout(r, 5000)); };

function meta(title, units) {
  return commitOffer({
    schema: OFFER_SCHEMA_ID, title, description: "Team-operated COTALLY Mainnet canary order. Not a real product; used to verify settlement, rebates and refunds with real QUSDC.",
    productType: "other", unitLabel: "canary unit", unitsOffered: units, merchantDisplayName: "COTALLY team (canary)",
    fulfilment: { method: "other", details: "Nothing is delivered. This order exists only to test settlement on QIE Mainnet.", timeline: "Not applicable" },
    merchantTerms: "Canary order operated by the COTALLY team with its own wallets. No product or service is sold.", deliveryDisclaimer: DELIVERY_DISCLAIMER,
  });
}
async function create(label, m, base, minUnits, maxUnits, tier, fundWindow) {
  const now = await chainNow();
  const fundingDeadline = now + fundWindow;
  const params = { payoutRecipient: acct.merchant.address, offerHash: m.offerHash, baseUnitPrice: base, minUnits, maxUnits, fundingDeadline, acceptanceDeadline: fundingDeadline + ACCEPT_GAP };
  const rc = await C("merchant", "createOrder", [params, [tier]], label);
  const ev = txs.at(-1).events.find((e) => e.event === "OrderCreated");
  if (!ev) throw new Error(`${label}: no OrderCreated event in receipt ${rc.transactionHash}`);
  return { id: ev.args.orderId, fundingDeadline, acceptanceDeadline: fundingDeadline + ACCEPT_GAP, canonicalJson: m.canonicalJson, offerHash: m.offerHash };
}
const expectRevert = async (who, fn, args, name) => {
  try { await pub.simulateContract({ account: acct[who], address: contract, abi: orders.abi, functionName: fn, args }); return { expected: name, result: "SUCCEEDED (unexpected)" }; } catch (e) { const got = e.cause?.data?.errorName ?? e.shortMessage; return { expected: name, result: got, pass: got === name }; }
};

const out = { scenarios: {} };
let failure = null;
try {
  // Create B and C first so their deadlines run while A settles.
  const B = await create("B create (failed minimum)", meta("COTALLY canary B — failed minimum", 3), Q(0.01), 2, 3, { thresholdUnits: 3, pricePerUnit: Q(0.009) }, FUND_WINDOW);
  const Cc = await create("C create (failed acceptance)", meta("COTALLY canary C — failed acceptance", 2), Q(0.01), 1, 2, { thresholdUnits: 2, pricePerUnit: Q(0.009) }, FUND_WINDOW);
  await approve("b1", Q(0.01), "B buyer1 approve exactly 0.01"); await C("b1", "joinOrder", [B.id, 1], "B buyer1 join 1 unit");
  await approve("b2", Q(0.01), "C buyer2 approve exactly 0.01"); await C("b2", "joinOrder", [Cc.id, 1], "C buyer2 join 1 unit");

  const A = await create("A create (accepted)", meta("COTALLY canary A — accepted with rebate", 2), Q(0.01), 1, 2, { thresholdUnits: 2, pricePerUnit: Q(0.008) }, 600n);
  await approve("b1", Q(0.01), "A buyer1 approve exactly 0.01"); await C("b1", "joinOrder", [A.id, 1], "A buyer1 join 1 unit");
  await approve("b2", Q(0.01), "A buyer2 approve exactly 0.01"); await C("b2", "joinOrder", [A.id, 1], "A buyer2 join 1 unit (sells out)");
  const [priceA, finalA] = await pub.readContract({ address: contract, abi: orders.abi, functionName: "getClearingPrice", args: [A.id] });
  await C("merchant", "acceptOrder", [A.id], "A merchant accept");
  const payoutBefore = await bal(acct.merchant.address);
  await C("merchant", "claimMerchantProceeds", [A.id], "A merchant proceeds to payout");
  const payoutDelta = (await bal(acct.merchant.address)) - payoutBefore;
  await C("b1", "claimRebate", [A.id], "A buyer1 claim rebate");
  await C("b2", "claimRebate", [A.id], "A buyer2 claim rebate");
  out.scenarios.A = { orderId: A.id, provisionalPriceBeforeAccept: priceA, finalBeforeAccept: finalA, merchantProceeds: payoutDelta, duplicateRebate: await expectRevert("b1", "claimRebate", [A.id], "AlreadyClaimed"), duplicateProceeds: await expectRevert("merchant", "claimMerchantProceeds", [A.id], "AlreadyClaimed"), canonicalJson: A.canonicalJson, offerHash: A.offerHash };

  await waitUntil(B.fundingDeadline);
  await C("b1", "claimRefund", [B.id], "B buyer1 claim refund");
  out.scenarios.B = { orderId: B.id, duplicateRefund: await expectRevert("b1", "claimRefund", [B.id], "AlreadyClaimed"), canonicalJson: B.canonicalJson, offerHash: B.offerHash };

  await waitUntil(Cc.acceptanceDeadline);
  out.scenarios.C = { orderId: Cc.id, lateAccept: await expectRevert("merchant", "acceptOrder", [Cc.id], "InvalidStatus") };
  await C("b2", "claimRefund", [Cc.id], "C buyer2 claim refund");
  out.scenarios.C.duplicateRefund = await expectRevert("b2", "claimRefund", [Cc.id], "AlreadyClaimed");
  Object.assign(out.scenarios.C, { canonicalJson: Cc.canonicalJson, offerHash: Cc.offerHash });
} catch (e) {
  failure = e.shortMessage ?? e.message;
}

const after = await snapshot();
const d = (k) => after[k].qusdc - before[k].qusdc;
const checks = [
  ["A clearing price 0.008 after sell-out", out.scenarios.A?.provisionalPriceBeforeAccept === Q(0.008)],
  ["A merchant proceeds exactly 0.016", out.scenarios.A?.merchantProceeds === Q(0.016)],
  ["buyer1 net −0.008 (A 0.01 − 0.002 rebate; B refunded)", d("b1") === -Q(0.008)],
  ["buyer2 net −0.008 (A 0.01 − 0.002 rebate; C refunded)", d("b2") === -Q(0.008)],
  ["merchant net +0.016", d("merchant") === Q(0.016)],
  ["contract QUSDC unchanged", d("contract") === 0n],
  ["no outstanding liabilities from the canary", after.solvency.liabilities === before.solvency.liabilities && after.solvency.deficit === 0n],
  ["duplicate claims refused (simulation)", [out.scenarios.A?.duplicateRebate, out.scenarios.A?.duplicateProceeds, out.scenarios.B?.duplicateRefund, out.scenarios.C?.duplicateRefund].every((x) => x?.pass)],
  ["late acceptance refused (simulation)", out.scenarios.C?.lateAccept?.pass === true],
].map(([id, ok]) => ({ id, status: ok ? "PASS" : "FAIL" }));
const pass = !failure && checks.every((c) => c.status === "PASS");
const gasSpent = Object.fromEntries(["merchant", "b1", "b2"].map((k) => [k, formatUnits(before[k].qie - after[k].qie, 18)]));
await writeJson(evidencePath, { status: pass ? "PASS" : "FAIL", chainId: 1990, contract, label: "Team-operated canary wallets; not customer activity.", wallets: plan.wallets, failure, before, after, qusdcDeltas: { merchant: d("merchant"), b1: d("b1"), b2: d("b2"), contract: d("contract") }, qieGasSpent: gasSpent, scenarios: out.scenarios, checks, transactions: txs, explorer: `https://mainnet.qie.digital/address/${contract}`, finishedAt: new Date().toISOString() });
for (const c of checks) log(`${c.status.padEnd(5)} ${c.id}`);
if (pass) {
  manifest.canary = "PASS";
  manifest.canaryEvidence = evidencePath;
  await writeJson("packages/chain/deployments/mainnet.json", manifest);
}
log(`\nCanary ${pass ? "PASS" : "FAIL"}${failure ? ` (${failure})` : ""}. Evidence: ${evidencePath}`);
process.exit(pass ? 0 : 1);
