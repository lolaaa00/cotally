// npm run rehearse:mainnet-fork — full lifecycle on a LOCAL anvil fork of QIE Mainnet using the REAL QUSDC bytecode/state.
// Nothing is sent to QIE: only anvil's public dev keys are used, on chain id 31337. Requires Foundry's anvil (ANVIL_BIN or PATH).
// This is not a Mainnet deployment, a Testnet run or a canary: it does not exercise QIE consensus, gas market, RPC writes or wallets.
import { createPublicClient, createWalletClient, http, keccak256, toHex, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { localChain, MAINNET_QUSDC_ADDRESS } from "../packages/chain/dist/index.js";
import { HARDHAT_KEYS, buildInfo, gitCommit, loadArtifact, log, rpcAlive, sha256, startProcess, waitFor, writeJson, fail, LOCAL_CAPS, exposureCaps, runtimeMatchesArtifact } from "./lib/common.mjs";
import { makeContext, runLifecycle } from "./lib/lifecycle.mjs";

const upstream = process.env.QIE_MAINNET_RPC_URL || "https://rpc1mainnet.qie.digital/";
const PORT = 8549, rpcUrl = `http://127.0.0.1:${PORT}`;
if ((await rpcAlive(upstream).catch(() => null)) !== 1990) fail(`Upstream ${upstream} is not QIE Mainnet`);
if (await rpcAlive(rpcUrl).catch(() => null)) fail(`Port ${PORT} already in use`);
const { sha, dirty } = gitCommit();
const anvil = startProcess("anvil", process.env.ANVIL_BIN || "anvil", ["--fork-url", upstream, "--chain-id", "31337", "--hardfork", "shanghai", "--port", String(PORT), "--silent"], { quiet: true });
anvil.on("error", (e) => fail(`anvil could not start (${e.message}). Install Foundry or set ANVIL_BIN.`));
const qusdcAbi = parseAbi(["function VAULT_ROLE() view returns (bytes32)", "function DEFAULT_ADMIN_ROLE() view returns (bytes32)", "function hasRole(bytes32,address) view returns (bool)", "function burn(address,uint256)", "function transfer(address,uint256) returns (bool)", "function balanceOf(address) view returns (uint256)", "function decimals() view returns (uint8)"]);
const explorer = "https://mainnet.qie.digital/api/v2";
const out = { environment: "local anvil fork of QIE Mainnet (chain id 31337 locally)", notMainnet: true, sourceCommit: sha, workingTreeDirty: dirty, startedAt: new Date().toISOString(), upstream };
let code = 0;
try {
  await waitFor(() => rpcAlive(rpcUrl).then((id) => id === 31337), { timeoutMs: 60_000, label: "anvil fork" });
  const chain = { ...localChain, rpcUrls: { default: { http: [rpcUrl] } } };
  const pub = createPublicClient({ chain, transport: http(rpcUrl, { timeout: 60_000 }) });
  const deployer = createWalletClient({ account: privateKeyToAccount(HARDHAT_KEYS[0]), chain, transport: http(rpcUrl) });
  const rpc = (method, params) => pub.request({ method, params });
  const block = await pub.getBlock();
  const q = (functionName, args = []) => pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: qusdcAbi, functionName, args });
  if ((await q("decimals")) !== 6) throw new Error("forked QUSDC decimals != 6");
  out.fork = { block: block.number, blockHash: block.hash, qusdcRuntimeSha256: sha256(await pub.getCode({ address: MAINNET_QUSDC_ADDRESS })) };

  const impersonated = async (from, functionName, args) => {
    await rpc("anvil_impersonateAccount", [from]);
    await rpc("anvil_setBalance", [from, toHex(10n ** 18n)]);
    const w = createWalletClient({ account: from, chain, transport: http(rpcUrl) });
    const hash = await w.writeContract({ address: MAINNET_QUSDC_ADDRESS, abi: qusdcAbi, functionName, args });
    const rc = await pub.waitForTransactionReceipt({ hash });
    await rpc("anvil_stopImpersonatingAccount", [from]);
    if (rc.status !== "success") throw new Error(`${functionName} reverted`);
  };

  const orders = await loadArtifact("CotallyOrders");
  const hash = await deployer.deployContract({ abi: orders.abi, bytecode: orders.bytecode, args: [MAINNET_QUSDC_ADDRESS, ...LOCAL_CAPS] });
  const rc = await pub.waitForTransactionReceipt({ hash });
  if (rc.status !== "success") throw new Error("fork deployment reverted");
  const address = rc.contractAddress;
  out.deployment = { address, gasUsed: rc.gasUsed, runtimeSha256: sha256(await pub.getCode({ address })), ...(await buildInfo()) };

  // Fund dev buyers with forked QUSDC by impersonating real holders locally.
  const holders = (await (await fetch(`${explorer}/tokens/${MAINNET_QUSDC_ADDRESS}/holders`)).json()).items.map((i) => i.address.hash);
  for (const k of HARDHAT_KEYS.slice(2, 5)) {
    const to = privateKeyToAccount(k).address;
    const need = 600_000_000n;
    let done = false;
    for (const h of holders) if (!done && (await q("balanceOf", [h])) >= need) { await impersonated(h, "transfer", [to, need]); done = true; }
    if (!done) throw new Error("no forked holder with enough QUSDC");
  }

  const ctx = await makeContext({ chain, rpcUrl, ordersAddress: address, tokenAddress: MAINNET_QUSDC_ADDRESS, keys: HARDHAT_KEYS, timeMode: "instant" });
  const results = await runLifecycle(ctx);
  out.lifecycle = { checks: ctx.checks, transactions: ctx.transactions, results };
  const failed = ctx.checks.filter((c) => c.status !== "PASS");

  // Residual-risk demonstration: can a QUSDC VAULT_ROLE holder burn pooled deposits?
  const role = await q("VAULT_ROLE");
  const info = await (await fetch(`${explorer}/addresses/${MAINNET_QUSDC_ADDRESS}`)).json();
  const logs = await (await fetch(`${explorer}/addresses/${MAINNET_QUSDC_ADDRESS}/logs?topic=${keccak256(toHex("RoleGranted(bytes32,address,address)"))}`)).json();
  const candidates = [...new Set([...holders, info.creator_address_hash, ...(logs.items ?? []).flatMap((l) => (l.topics ?? []).slice(2, 3).filter(Boolean).map((t) => `0x${t.slice(-40)}`))].filter(Boolean))];
  const vaults = [];
  for (const c of candidates) if (await q("hasRole", [role, c])) vaults.push(c);
  const admin = info.creator_address_hash ? await q("hasRole", [await q("DEFAULT_ADMIN_ROLE"), info.creator_address_hash]) : null;
  out.issuerRisk = { vaultRoleHoldersFound: vaults, creator: info.creator_address_hash, creatorHasAdminRole: admin, creatorIsContract: info.creator_address_hash ? Boolean(await pub.getCode({ address: info.creator_address_hash })) : null, demonstrated: false };
  if (vaults.length) {
    const b = ctx.wallets[2], now = (await pub.getBlock()).timestamp;
    const params = { payoutRecipient: ctx.accounts[1].address, offerHash: keccak256("0x01"), baseUnitPrice: 10_000_000n, minUnits: 5, maxUnits: 10, fundingDeadline: now + 300n, acceptanceDeadline: now + 600n };
    await pub.waitForTransactionReceipt({ hash: await ctx.wallets[0].writeContract({ address, abi: orders.abi, functionName: "createOrder", args: [params, [{ thresholdUnits: 5, pricePerUnit: 9_000_000n }]] }) });
    const id = await pub.readContract({ address, abi: orders.abi, functionName: "orderCount" });
    await pub.waitForTransactionReceipt({ hash: await b.writeContract({ address, abi: orders.abi, functionName: "joinOrder", args: [id, 2] }) });
    const held = await q("balanceOf", [address]);
    await impersonated(vaults[0], "burn", [address, held]);
    // Exposure control: after the burn the pool is short, so new deposits must be refused.
    let joinAfterBurn = "succeeded";
    try { await pub.simulateContract({ account: ctx.accounts[3], address, abi: orders.abi, functionName: "joinOrder", args: [id, 1] }); } catch (e) { joinAfterBurn = /PoolInsolvent/.test(String(e.shortMessage ?? e.message) + JSON.stringify(e.cause?.data ?? "", (_k, v) => (typeof v === "bigint" ? v.toString() : v))) || e.cause?.data?.errorName === "PoolInsolvent" ? "PoolInsolvent" : `reverted: ${e.shortMessage ?? e.message}`; }
    const [, , deficit] = await pub.readContract({ address, abi: orders.abi, functionName: "solvency" });
    ctx.checks.push({ id: "F-04 new deposits refused after issuer burn", status: joinAfterBurn === "PoolInsolvent" && deficit > 0n ? "PASS" : "FAIL", detail: `join simulation: ${joinAfterBurn}; deficit ${deficit}` });
    await rpc("evm_setNextBlockTimestamp", [toHex(now + 301n)]); await rpc("evm_mine", []);
    let refund = "succeeded";
    try { await pub.simulateContract({ account: b.account, address, abi: orders.abi, functionName: "claimRefund", args: [id] }); } catch { refund = "reverted"; }
    out.issuerRisk = { ...out.issuerRisk, demonstrated: (await q("balanceOf", [address])) === 0n && refund === "reverted", poolBefore: held, poolAfterBurn: await q("balanceOf", [address]), buyerRefundAfterBurn: refund };
  }
  // Proposed Mainnet caps on real QUSDC: immutables set, an over-cap order refused.
  const caps = await exposureCaps();
  if (caps.args) {
    const h2 = await deployer.deployContract({ abi: orders.abi, bytecode: orders.bytecode, args: [MAINNET_QUSDC_ADDRESS, ...caps.args] });
    const capped = (await pub.waitForTransactionReceipt({ hash: h2 })).contractAddress;
    const [o, t] = await Promise.all(["maxOrderDeposit", "maxTotalLiabilities"].map((functionName) => pub.readContract({ address: capped, abi: orders.abi, functionName })));
    const bc = runtimeMatchesArtifact(await pub.getCode({ address: capped }), orders);
    ctx.checks.push({ id: "deployed runtime bytecode matches the build artifact (immutables masked)", status: bc.match ? "PASS" : "FAIL", detail: bc.reason ?? "match" });
    const now2 = (await pub.getBlock()).timestamp;
    const over = { payoutRecipient: ctx.accounts[1].address, offerHash: keccak256("0x02"), baseUnitPrice: caps.args[0] / 10n + 1n, minUnits: 1, maxUnits: 10, fundingDeadline: now2 + 300n, acceptanceDeadline: now2 + 600n };
    let overCap = "succeeded";
    try { await pub.simulateContract({ account: ctx.accounts[0], address: capped, abi: orders.abi, functionName: "createOrder", args: [over, [{ thresholdUnits: 10, pricePerUnit: 1n }]] }); } catch (e) { overCap = /OrderDepositCapExceeded/.test(String(e.shortMessage ?? e.message)) || e.cause?.data?.errorName === "OrderDepositCapExceeded" ? "OrderDepositCapExceeded" : `reverted: ${e.shortMessage ?? e.message}`; }
    ctx.checks.push({ id: "proposed Mainnet caps enforced on fork", status: o === caps.args[0] && t === caps.args[1] && overCap === "OrderDepositCapExceeded" ? "PASS" : "FAIL", detail: `caps ${o}/${t}; over-cap order: ${overCap}` });
    out.mainnetCapsDeployment = { address: capped, maxOrderDeposit: o, maxTotalLiabilities: t, approved: caps.approved };
  }
  const failed2 = ctx.checks.filter((c) => c.status !== "PASS");
  out.status = failed2.length ? "FAIL" : "PASS";
  log(`\nFork rehearsal ${out.status}: ${ctx.checks.length - failed2.length}/${ctx.checks.length} checks, ${ctx.transactions.length} local transactions, real QUSDC at fork block ${block.number}`);
  log("Issuer risk:", out.issuerRisk);
  if (failed2.length) code = 1;
} catch (e) {
  out.status = "FAIL"; out.error = e.shortMessage ?? e.message; console.error(e); code = 1;
} finally {
  anvil.kill();
}
out.finishedAt = new Date().toISOString();
await writeJson("evidence/mainnet/fork-rehearsal.json", out);
process.exit(code);
