// npm run prepare:mainnet — READ-ONLY Mainnet readiness check. Never signs or broadcasts.
import { createPublicClient, http, encodeDeployData, formatEther, getAddress, isAddress } from "viem";
import { readFile } from "node:fs/promises";
import { qieMainnet, MAINNET_QUSDC_ADDRESS, erc20Abi } from "../packages/chain/dist/index.js";
import { loadEnvFile, loadArtifact, buildInfo, gitCommit, readJson, writeJson, log, r, testnetWaiver, codeChangedSince, independentReview, exposureCaps } from "./lib/common.mjs";

/** The exact phrase the owner must supply to broadcast. Binds chain, token, caps, signer and commit. */
export function authorisationPhrase({ signer, caps, commit }) {
  return `I AUTHORISE COTALLY MAINNET DEPLOYMENT chain=1990 token=${MAINNET_QUSDC_ADDRESS} maxOrderDeposit=${caps[0]} maxTotalLiabilities=${caps[1]} signer=${signer} commit=${commit}`;
}

export async function mainnetReadiness() {
  await loadEnvFile();
  const checks = [];
  const add = (id, ok, detail, blocking = true) => checks.push({ id, status: ok === null ? "NOT_RUN" : ok ? "PASS" : blocking ? "FAIL" : "WARN", detail });
  const rpc = process.env.QIE_MAINNET_RPC_URL || "https://rpc1mainnet.qie.digital/";
  const pub = createPublicClient({ chain: qieMainnet, transport: http(rpc, { timeout: 20_000, retryCount: 2 }) });

  let chainId = null;
  try {
    chainId = await pub.getChainId();
  } catch (e) {
    add("rpc-health", false, `Mainnet RPC unreachable: ${e.shortMessage ?? e.message}`);
  }
  if (chainId !== null) add("chain-id", chainId === 1990, `eth_chainId = ${chainId}`);

  if (chainId === 1990) {
    const code = await pub.getCode({ address: MAINNET_QUSDC_ADDRESS });
    add("qusdc-code", Boolean(code && code !== "0x"), `QUSDC ${MAINNET_QUSDC_ADDRESS} bytecode ${code ? (code.length - 2) / 2 : 0} bytes`);
    const dec = await pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: erc20Abi, functionName: "decimals" });
    add("qusdc-decimals", dec === 6, `decimals = ${dec}`);
    const sym = await pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: erc20Abi, functionName: "symbol" });
    add("qusdc-symbol", sym === "QUSDC", `symbol = ${sym} (symbol alone is not trusted; address is pinned)`, false);
  }

  const bi = await buildInfo();
  add("compiler-settings", bi.evmVersion === "shanghai" && bi.optimizer?.enabled === true, `solc ${bi.solcVersion}, optimizer ${JSON.stringify(bi.optimizer)}, evm ${bi.evmVersion}`);
  const orders = await loadArtifact("CotallyOrders");
  const caps = await exposureCaps();
  const ctorArgs = [MAINNET_QUSDC_ADDRESS, ...(caps.args ?? [1n, 1n])];
  add("exposure-caps", caps.approved ? true : null, caps.detail);
  const deployer = process.env.MAINNET_DEPLOYER_ADDRESS;
  if (deployer && !isAddress(deployer)) add("deployer-address", false, "MAINNET_DEPLOYER_ADDRESS is not a valid address");
  let estimate = null;
  if (chainId === 1990) {
    try {
      const gas = await pub.estimateGas({ account: deployer && isAddress(deployer) ? deployer : "0x000000000000000000000000000000000000dEaD", data: encodeDeployData({ abi: orders.abi, bytecode: orders.bytecode, args: ctorArgs }) });
      const price = await pub.getGasPrice();
      estimate = { gas: gas.toString(), gasPriceWei: price.toString(), costQIE: formatEther(gas * price) };
      add("deploy-cost-estimate", true, `~${gas} gas × ${price} wei = ${formatEther(gas * price)} QIE (estimate only)`);
      if (deployer && isAddress(deployer)) {
        const bal = await pub.getBalance({ address: deployer });
        add("deployer-gas-balance", bal > (gas * price * 3n) / 2n, `deployer ${getAddress(deployer)} holds ${formatEther(bal)} QIE`);
      } else add("deployer-gas-balance", null, "Set MAINNET_DEPLOYER_ADDRESS (public address only) to check gas balance");
    } catch (e) {
      add("deploy-cost-estimate", false, e.shortMessage ?? e.message);
    }
  }

  const { sha, dirty } = gitCommit();
  add("source-commit", Boolean(sha) && !dirty, `commit ${sha ?? "none"}${dirty ? " (working tree has uncommitted changes)" : ""}`);
  const findings = await readFile(r("docs/security/FINDINGS.md"), "utf8").catch(() => "");
  const openHigh = /\|\s*(Critical|High)\s*\|[^\n]*\|\s*Open\s*\|/i.test(findings);
  add("no-open-critical-high", findings.length > 0 && !openHigh, findings ? (openHigh ? "Open Critical/High finding present" : "No open Critical/High findings recorded") : "docs/security/FINDINGS.md missing");
  const tn = await readJson("evidence/testnet/balance-reconciliation.json");
  const waiver = await testnetWaiver();
  if (tn?.status !== "PASS" && waiver.waived) checks.push({ id: "testnet-verified", status: "WAIVED", detail: `NOT verified on Testnet. ${waiver.detail}` });
  else add("testnet-verified", tn?.status === "PASS", `Testnet lifecycle evidence status: ${tn?.status ?? "missing"} (${waiver.detail})`);
  const local = await readJson("evidence/local/test-results.json");
  add("local-gate", Boolean(local?.steps?.length >= 8 && local.steps.every((s) => s.status === "PASS") && !local.workingTreeDirty && codeChangedSince(local.sourceCommit).length === 0), `full local gate at ${local?.sourceCommit ?? "never"}`);
  const mm = await readJson("packages/chain/deployments/mainnet.json");
  add("mainnet-manifest-clean", mm?.status === "NOT_DEPLOYED" || mm?.paymentToken === MAINNET_QUSDC_ADDRESS, `mainnet manifest status ${mm?.status}`);
  add("no-mock-on-mainnet", !mm?.paymentToken || mm.paymentToken === MAINNET_QUSDC_ADDRESS, "Mainnet payment token must be official QUSDC; MockQUSDC is never deployed to 1990");
  const review = await independentReview();
  if (review.state === "SIGNED_OFF") add("independent-review", true, review.detail);
  else if (review.state === "WAIVED") checks.push({ id: "independent-review", status: "WAIVED", detail: review.detail });
  else if (review.state === "OWNER_ACCEPTED") checks.push({ id: "independent-review", status: "WAIVED", detail: review.detail });
  else add("independent-review", null, review.detail);

  const blocking = checks.filter((c) => c.status === "FAIL" || (c.status === "NOT_RUN" && ["independent-review", "exposure-caps", "deployer-gas-balance"].includes(c.id)));
  const report = {
    generatedAt: new Date().toISOString(),
    readOnly: true,
    status: blocking.length === 0 ? "MAINNET_CANDIDATE" : "BLOCKED",
    rpc,
    constructorArgs: ctorArgs.map(String),
    compiler: bi,
    estimate,
    checks,
    authorisationPhrase: authorisationPhrase({ signer: deployer && isAddress(deployer) ? getAddress(deployer) : "<DEPLOYER_ADDRESS>", caps: ctorArgs.slice(1), commit: sha ?? "<COMMIT>" }),
    bytecodeNote: "Runtime bytecode differs between networks only in the immutable paymentToken reference (see compiler.immutableReferences); creation bytecode before constructor args is identical for the same commit.",
  };
  await writeJson("evidence/mainnet/readiness.json", report);
  return report;
}

if (process.argv[1]?.endsWith("prepare-mainnet.mjs")) {
  const rep = await mainnetReadiness();
  for (const c of rep.checks) log(`${c.status.padEnd(8)} ${c.id}: ${c.detail}`);
  log(`\nMainnet readiness: ${rep.status} (read-only; nothing was broadcast)`);
  process.exit(0);
}
