// Reusable end-to-end financial lifecycle runner (local Hardhat or QIE Testnet).
// Every reported success is backed by a status=success receipt AND a post-state / balance check.
// Expected-failure (adversarial) cases are checked by simulation (eth_call) and recorded with the decoded error.
import { createPublicClient, createWalletClient, http, keccak256, toHex, decodeEventLog, BaseError, ContractFunctionRevertedError } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { loadArtifact, log } from "./common.mjs";

const USDC = 1_000_000n;

export async function makeContext({ chain, rpcUrl, ordersAddress, tokenAddress, keys, timeMode }) {
  const transport = http(rpcUrl, { retryCount: 3, timeout: 30_000 });
  const pub = createPublicClient({ chain, transport });
  const accounts = keys.map((k) => privateKeyToAccount(k));
  const wallets = accounts.map((account) => createWalletClient({ account, chain, transport }));
  const ordersArt = await loadArtifact("CotallyOrders");
  const tokenArt = await loadArtifact("MockQUSDC");
  return { chain, pub, accounts, wallets, ordersAddress, tokenAddress, ordersAbi: ordersArt.abi, tokenAbi: tokenArt.abi, timeMode, transactions: [], checks: [] };
}

async function send(ctx, label, walletIdx, address, abi, functionName, args) {
  const w = ctx.wallets[walletIdx];
  const { request } = await ctx.pub.simulateContract({ account: w.account, address, abi, functionName, args });
  const hash = await w.writeContract(request);
  const receipt = await ctx.pub.waitForTransactionReceipt({ hash, timeout: 180_000 });
  const rec = { label, functionName, from: w.account.address, hash, blockNumber: receipt.blockNumber, status: receipt.status, gasUsed: receipt.gasUsed };
  ctx.transactions.push(rec);
  if (receipt.status !== "success") throw new Error(`${label}: receipt status ${receipt.status} (${hash})`);
  log(`  ✓ ${label} — ${hash} (block ${receipt.blockNumber})`);
  return receipt;
}

async function expectRevert(ctx, label, walletIdx, address, abi, functionName, args, expected) {
  try {
    await ctx.pub.simulateContract({ account: ctx.wallets[walletIdx].account, address, abi, functionName, args });
    ctx.checks.push({ id: label, status: "FAIL", detail: `expected revert ${expected}, simulation succeeded` });
    throw new Error(`${label}: expected revert ${expected} but call would succeed`);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith(label)) throw e;
    let name = "unknown";
    if (e instanceof BaseError) {
      const rv = e.walk((x) => x instanceof ContractFunctionRevertedError);
      name = rv?.data?.errorName ?? rv?.shortMessage ?? e.shortMessage;
    }
    const pass = expected === "*" || name === expected;
    ctx.checks.push({ id: label, status: pass ? "PASS" : "FAIL", detail: `reverted with ${name}${pass ? "" : `, expected ${expected}`}`, method: "eth_call simulation (no transaction broadcast)" });
    if (!pass) throw new Error(`${label}: reverted with ${name}, expected ${expected}`);
    log(`  ✓ ${label} → ${name}`);
  }
}

const bal = (ctx, a) => ctx.pub.readContract({ address: ctx.tokenAddress, abi: ctx.tokenAbi, functionName: "balanceOf", args: [a] });
const order = (ctx, id) => ctx.pub.readContract({ address: ctx.ordersAddress, abi: ctx.ordersAbi, functionName: "getOrder", args: [id] });
const status = async (ctx, id) => Number(await ctx.pub.readContract({ address: ctx.ordersAddress, abi: ctx.ordersAbi, functionName: "getOrderStatus", args: [id] }));

function check(ctx, id, cond, detail) {
  ctx.checks.push({ id, status: cond ? "PASS" : "FAIL", detail });
  if (!cond) throw new Error(`${id} failed: ${detail}`);
  log(`  ✓ ${id}: ${detail}`);
}

async function chainTime(ctx) {
  return (await ctx.pub.getBlock()).timestamp;
}

/** Advance to timestamp `ts`: instant on local (evm_increaseTime), real waiting on public networks. */
async function advanceTo(ctx, ts) {
  if (ctx.timeMode === "instant") {
    await ctx.pub.request({ method: "evm_setNextBlockTimestamp", params: [toHex(ts)] });
    await ctx.pub.request({ method: "evm_mine", params: [] });
    return;
  }
  for (;;) {
    const now = await chainTime(ctx);
    if (now >= ts) return;
    const wait = Number(ts - now) + 3;
    log(`  … waiting ~${wait}s for chain time to reach ${ts} (now ${now})`);
    await new Promise((res) => setTimeout(res, Math.min(wait, 30) * 1000));
  }
}

async function createOrder(ctx, merchantIdx, payout, p) {
  const now = await chainTime(ctx);
  const fundingDeadline = now + BigInt(p.fundingWindow);
  const params = {
    payoutRecipient: payout,
    offerHash: keccak256(toHex(`cotally-lifecycle-${p.label}-${now}`)),
    baseUnitPrice: p.base,
    minUnits: p.min,
    maxUnits: p.max,
    fundingDeadline,
    acceptanceDeadline: fundingDeadline + BigInt(p.acceptWindow),
  };
  const receipt = await send(ctx, `${p.label}: createOrder`, merchantIdx, ctx.ordersAddress, ctx.ordersAbi, "createOrder", [params, p.tiers]);
  const ev = receipt.logs
    .filter((l) => l.address.toLowerCase() === ctx.ordersAddress.toLowerCase())
    .map((l) => { try { return decodeEventLog({ abi: ctx.ordersAbi, data: l.data, topics: l.topics }); } catch { return null; } })
    .find((d) => d?.eventName === "OrderCreated");
  if (!ev) throw new Error("OrderCreated event missing from successful receipt");
  return { id: ev.args.orderId, params };
}

/**
 * Wallet roles: 0 deployer/merchant, 1 payout, 2..4 buyers, 5 outsider.
 * Prerequisite: buyers hold mock tokens and native gas.
 */
export async function runLifecycle(ctx, { windows = { funding: 90, accept: 90 } } = {}) {
  const M = 0, P = 1, B = [2, 3, 4], X = 5;
  const addr = (i) => ctx.accounts[i].address;
  const results = { scenarios: {} };

  // Approvals: exact amounts per join are realistic; here each buyer approves a bounded budget once.
  for (const b of B) await send(ctx, `approve buyer${b}`, b, ctx.tokenAddress, ctx.tokenAbi, "approve", [ctx.ordersAddress, 2_000n * USDC]);

  // --- T-01 successful discounted sale (closes by selling out, so no waiting needed) ---
  log("\nT-01 successful group purchase");
  const s1 = await createOrder(ctx, M, addr(P), { label: "T-01", base: 100n * USDC, min: 2, max: 6, fundingWindow: windows.funding, acceptWindow: windows.accept, tiers: [{ thresholdUnits: 4, pricePerUnit: 90n * USDC }, { thresholdUnits: 6, pricePerUnit: 80n * USDC }] });
  const before1 = { contract: await bal(ctx, ctx.ordersAddress), payout: await bal(ctx, addr(P)), b: await Promise.all(B.map((b) => bal(ctx, addr(b)))) };
  await send(ctx, "T-01: buyer A joins 1", B[0], ctx.ordersAddress, ctx.ordersAbi, "joinOrder", [s1.id, 1]);
  await send(ctx, "T-01: buyer B joins 2", B[1], ctx.ordersAddress, ctx.ordersAbi, "joinOrder", [s1.id, 2]);
  await send(ctx, "T-01: buyer C joins 3 (sells out)", B[2], ctx.ordersAddress, ctx.ordersAbi, "joinOrder", [s1.id, 3]);
  check(ctx, "T-01 sold-out closes funding", (await status(ctx, s1.id)) === 1, "status AWAITING_ACCEPTANCE immediately at max units");
  await expectRevert(ctx, "T-04 oversubscription rejected", X, ctx.ordersAddress, ctx.ordersAbi, "joinOrder", [s1.id, 1], "InvalidStatus");
  await expectRevert(ctx, "T-04 non-merchant acceptance rejected", X, ctx.ordersAddress, ctx.ordersAbi, "acceptOrder", [s1.id], "NotMerchant");
  await expectRevert(ctx, "T-04 refund on qualifying order rejected", B[0], ctx.ordersAddress, ctx.ordersAbi, "claimRefund", [s1.id], "InvalidStatus");
  await expectRevert(ctx, "T-04 proceeds before acceptance rejected", M, ctx.ordersAddress, ctx.ordersAbi, "claimMerchantProceeds", [s1.id], "InvalidStatus");
  await send(ctx, "T-01: merchant accepts", M, ctx.ordersAddress, ctx.ordersAbi, "acceptOrder", [s1.id]);
  const o1 = await order(ctx, s1.id);
  check(ctx, "T-01 clearing price", o1.clearingPrice === 80n * USDC, `6 units -> 80 QUSDC (got ${o1.clearingPrice})`);
  check(ctx, "T-01 merchant entitlement", o1.merchantEntitlement === 480n * USDC, `${o1.merchantEntitlement} base units`);
  await send(ctx, "T-01: merchant claims proceeds", M, ctx.ordersAddress, ctx.ordersAbi, "claimMerchantProceeds", [s1.id]);
  await expectRevert(ctx, "T-04 double merchant withdrawal rejected", M, ctx.ordersAddress, ctx.ordersAbi, "claimMerchantProceeds", [s1.id], "AlreadyClaimed");
  for (const [i, b] of B.entries()) await send(ctx, `T-01: buyer ${"ABC"[i]} claims rebate`, b, ctx.ordersAddress, ctx.ordersAbi, "claimRebate", [s1.id]);
  await expectRevert(ctx, "T-04 repeated rebate claim rejected", B[0], ctx.ordersAddress, ctx.ordersAbi, "claimRebate", [s1.id], "AlreadyClaimed");
  await expectRevert(ctx, "T-04 rebate by non-participant rejected", X, ctx.ordersAddress, ctx.ordersAbi, "claimRebate", [s1.id], "NoPosition");
  const after1 = { contract: await bal(ctx, ctx.ordersAddress), payout: await bal(ctx, addr(P)), b: await Promise.all(B.map((b) => bal(ctx, addr(b)))) };
  const units1 = [1n, 2n, 3n];
  check(ctx, "T-01 payout balance delta", after1.payout - before1.payout === 480n * USDC, "+480 QUSDC to fixed payout recipient");
  units1.forEach((u, i) => check(ctx, `T-01 buyer ${"ABC"[i]} net cost`, before1.b[i] - after1.b[i] === u * 80n * USDC, `paid exactly ${u} x 80`));
  check(ctx, "T-01 contract holds nothing for order", after1.contract === before1.contract && (await order(ctx, s1.id)).totalWithdrawn === 600n * USDC, "withdrawn 600 = deposits 600");
  results.scenarios["T-01"] = { orderId: s1.id, before: before1, after: after1, status: "PASS" };

  // --- T-02 failed minimum ---
  log("\nT-02 failed minimum quantity");
  const s2 = await createOrder(ctx, M, addr(P), { label: "T-02", base: 50n * USDC, min: 5, max: 10, fundingWindow: windows.funding, acceptWindow: windows.accept, tiers: [{ thresholdUnits: 5, pricePerUnit: 45n * USDC }] });
  const before2 = await Promise.all(B.slice(0, 2).map((b) => bal(ctx, addr(b))));
  await send(ctx, "T-02: buyer A joins 1", B[0], ctx.ordersAddress, ctx.ordersAbi, "joinOrder", [s2.id, 1]);
  await send(ctx, "T-02: buyer B joins 2", B[1], ctx.ordersAddress, ctx.ordersAbi, "joinOrder", [s2.id, 2]);
  await expectRevert(ctx, "T-04 cancel after contribution rejected", M, ctx.ordersAddress, ctx.ordersAbi, "cancelOrder", [s2.id], "AlreadyContributed");

  // --- T-03 failed acceptance (created now so both expire in one wait) ---
  log("\nT-03 failed merchant acceptance");
  const s3 = await createOrder(ctx, M, addr(P), { label: "T-03", base: 20n * USDC, min: 1, max: 10, fundingWindow: windows.funding, acceptWindow: windows.accept, tiers: [{ thresholdUnits: 2, pricePerUnit: 18n * USDC }] });
  const before3 = await bal(ctx, addr(B[2]));
  await send(ctx, "T-03: buyer C joins 2", B[2], ctx.ordersAddress, ctx.ordersAbi, "joinOrder", [s3.id, 2]);

  await advanceTo(ctx, s2.params.fundingDeadline);
  await expectRevert(ctx, "T-04 late contribution rejected", B[0], ctx.ordersAddress, ctx.ordersAbi, "joinOrder", [s2.id, 1], "InvalidStatus");
  check(ctx, "T-02 status FAILED_MINIMUM", (await status(ctx, s2.id)) === 3, "funding closed below minimum");
  await expectRevert(ctx, "T-04 rebate on failed order rejected", B[0], ctx.ordersAddress, ctx.ordersAbi, "claimRebate", [s2.id], "InvalidStatus");
  await expectRevert(ctx, "T-04 merchant proceeds on failed order rejected", M, ctx.ordersAddress, ctx.ordersAbi, "claimMerchantProceeds", [s2.id], "InvalidStatus");
  await send(ctx, "T-02: buyer A refund", B[0], ctx.ordersAddress, ctx.ordersAbi, "claimRefund", [s2.id]);
  await send(ctx, "T-02: buyer B refund", B[1], ctx.ordersAddress, ctx.ordersAbi, "claimRefund", [s2.id]);
  await expectRevert(ctx, "T-04 repeated refund rejected", B[0], ctx.ordersAddress, ctx.ordersAbi, "claimRefund", [s2.id], "AlreadyClaimed");
  const after2 = await Promise.all(B.slice(0, 2).map((b) => bal(ctx, addr(b))));
  check(ctx, "T-02 full refunds reconcile", after2[0] === before2[0] && after2[1] === before2[1], "buyer balances restored exactly");
  results.scenarios["T-02"] = { orderId: s2.id, before: before2, after: after2, status: "PASS" };

  await advanceTo(ctx, s3.params.acceptanceDeadline);
  await expectRevert(ctx, "T-04 late acceptance rejected", M, ctx.ordersAddress, ctx.ordersAbi, "acceptOrder", [s3.id], "InvalidStatus");
  check(ctx, "T-03 status FAILED_ACCEPTANCE", (await status(ctx, s3.id)) === 4, "minimum met but acceptance window expired");
  await expectRevert(ctx, "T-03 merchant cannot withdraw", M, ctx.ordersAddress, ctx.ordersAbi, "claimMerchantProceeds", [s3.id], "InvalidStatus");
  await send(ctx, "T-03: buyer C refund", B[2], ctx.ordersAddress, ctx.ordersAbi, "claimRefund", [s3.id]);
  const after3 = await bal(ctx, addr(B[2]));
  check(ctx, "T-03 refund reconciles", after3 === before3, "buyer balance restored exactly");
  results.scenarios["T-03"] = { orderId: s3.id, before: before3, after: after3, status: "PASS" };

  const liabilities = await ctx.pub.readContract({ address: ctx.ordersAddress, abi: ctx.ordersAbi, functionName: "totalLiabilities" });
  const held = await bal(ctx, ctx.ordersAddress);
  check(ctx, "F8 balance covers liabilities", held >= liabilities, `held ${held} >= liabilities ${liabilities}`);
  results.liabilities = liabilities;
  results.contractBalance = held;
  return results;
}
