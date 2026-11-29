// npm run deploy:mainnet — GATED. Default is a dry run. Broadcasting requires ALL of:
//   1. --broadcast flag
//   2. MAINNET_DEPLOY_AUTHORIZATION equal to the exact phrase naming chain, token, signer and commit
//   3. QIE_MAINNET_DEPLOYER_PRIVATE_KEY provided for this invocation only (prefer a fresh, dedicated deployer)
//   4. prepare:mainnet status MAINNET_CANDIDATE on a clean working tree
// The existence of a key is never treated as authorisation.
import { createPublicClient, createWalletClient, http, getAddress, encodeDeployData, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { qieMainnet, MAINNET_QUSDC_ADDRESS } from "../packages/chain/dist/index.js";
import { loadArtifact, buildInfo, gitCommit, writeJson, readJson, log, fail, sha256, exposureCaps, runtimeMatchesArtifact, explicitTxFields } from "./lib/common.mjs";
import { mainnetReadiness, authorisationPhrase } from "./prepare-mainnet.mjs";

const broadcast = process.argv.includes("--broadcast");
const readiness = await mainnetReadiness();
for (const c of readiness.checks) log(`${c.status.padEnd(8)} ${c.id}: ${c.detail}`);
if (!broadcast) {
  log(`\nDRY RUN ONLY — no transaction was signed or sent. Readiness: ${readiness.status}.`);
  log(`To deploy after explicit human authorisation, set MAINNET_DEPLOY_AUTHORIZATION to:\n  ${readiness.authorisationPhrase}\nand run: npm run deploy:mainnet -- --broadcast`);
  process.exit(0);
}
if (readiness.status !== "MAINNET_CANDIDATE") fail("Mainnet readiness is not MAINNET_CANDIDATE. Refusing to broadcast.");
const rawKey = process.env.QIE_MAINNET_DEPLOYER_PRIVATE_KEY?.trim() ?? "";
const key = rawKey && !rawKey.startsWith("0x") ? `0x${rawKey}` : rawKey;
if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) fail("QIE_MAINNET_DEPLOYER_PRIVATE_KEY not provided for this invocation");
const account = privateKeyToAccount(key);
if (key.slice(2).toLowerCase() === (process.env.QIE_TESTNET_DEPLOYER_PRIVATE_KEY ?? "").trim().replace(/^0x/, "").toLowerCase()) fail("Refusing to reuse the Testnet key on Mainnet");
if (process.env.MAINNET_DEPLOYER_ADDRESS?.toLowerCase() !== account.address.toLowerCase()) fail("MAINNET_DEPLOYER_ADDRESS must equal the signer so its gas balance is checked first");
const existing = await readJson("packages/chain/deployments/mainnet.json");
if (existing?.status === "DEPLOYED") fail(`Already deployed at ${existing.contractAddress}; refusing to deploy a second instance`);
const { sha, dirty } = gitCommit();
if (dirty) fail("Working tree is dirty; Mainnet deploys must come from a committed, reviewed source");
const caps = await exposureCaps();
if (!caps.approved) fail(`Exposure caps not approved: ${caps.detail}`);
const expected = authorisationPhrase({ signer: account.address, caps: caps.args, commit: sha });
if (process.env.MAINNET_DEPLOY_AUTHORIZATION !== expected) fail(`MAINNET_DEPLOY_AUTHORIZATION does not match the required phrase:\n  ${expected}`);

const rpc = process.env.QIE_MAINNET_RPC_URL || "https://rpc1mainnet.qie.digital/";
const pub = createPublicClient({ chain: qieMainnet, transport: http(rpc) });
const wallet = createWalletClient({ account, chain: qieMainnet, transport: http(rpc) });
if ((await pub.getChainId()) !== 1990) fail("RPC is not QIE Mainnet");
const orders = await loadArtifact("CotallyOrders");
const deployArgs = [MAINNET_QUSDC_ADDRESS, ...caps.args];
const estimate = Object.assign(() => pub.estimateGas({ account: account.address, data: encodeDeployData({ abi: orders.abi, bytecode: orders.bytecode, args: deployArgs }) }), { from: account.address });
const tx = await explicitTxFields(pub, estimate, { data: encodeDeployData({ abi: orders.abi, bytecode: orders.bytecode, args: deployArgs }) });
const maxCost = tx.gas * tx.gasPrice;
if ((await pub.getBalance({ address: account.address })) < maxCost) fail(`Deployer cannot cover the maximum gas cost ${formatEther(maxCost)} QIE`);
log(`Deploying with gas limit ${tx.gas}, gas price ${tx.gasPrice} wei, nonce ${tx.nonce} (max cost ${formatEther(maxCost)} QIE)`);
const hash = await wallet.deployContract({ abi: orders.abi, bytecode: orders.bytecode, args: deployArgs, ...tx });
log(`Broadcast CotallyOrders deployment ${hash}`);
await writeJson("evidence/mainnet/deploy-broadcast.json", { status: "BROADCAST", chainId: 1990, hash, signer: account.address, commit: sha, caps: caps.args.map(String), broadcastAt: new Date().toISOString(), note: "Written immediately after broadcast so the hash survives a crash. Do not redeploy before reconciling this hash." });
const rc = await pub.waitForTransactionReceipt({ hash, timeout: 300_000 });
if (rc.status !== "success" || !rc.contractAddress) fail(`Deployment failed (${hash})`);
const code = await pub.getCode({ address: rc.contractAddress });
const read = (functionName) => pub.readContract({ address: rc.contractAddress, abi: orders.abi, functionName });
const [token, capOrder, capTotal, liabilities] = await Promise.all([read("paymentToken"), read("maxOrderDeposit"), read("maxTotalLiabilities"), read("totalLiabilities")]);
if (!code || code === "0x" || token.toLowerCase() !== MAINNET_QUSDC_ADDRESS.toLowerCase() || capOrder !== caps.args[0] || capTotal !== caps.args[1] || liabilities !== 0n) fail(`Post-deploy verification failed (${hash})`);
const bytecodeCheck = runtimeMatchesArtifact(code, orders);
if (!bytecodeCheck.match) fail(`Deployed bytecode does not match the reviewed build (${hash}): ${bytecodeCheck.reason}`);
const bi = await buildInfo();
await writeJson("packages/chain/deployments/mainnet.json", {
  environment: "mainnet", chainId: 1990, status: "DEPLOYED", contractAddress: getAddress(rc.contractAddress), paymentToken: MAINNET_QUSDC_ADDRESS,
  paymentTokenKind: "QUSDC (bridged USDC on QIE)", deploymentTransaction: hash, deploymentBlock: Number(rc.blockNumber), tokenDeploymentTransaction: null,
  sourceCommit: sha, compilerVersion: bi.solcVersion, optimizer: bi.optimizer, evmVersion: bi.evmVersion, abiSha256: bi.abiSha256, runtimeBytecodeSha256: sha256(code), runtimeMatchesArtifact: true,
  constructorArgs: [MAINNET_QUSDC_ADDRESS, ...caps.args.map(String)], maxOrderDeposit: String(caps.args[0]), maxTotalLiabilities: String(caps.args[1]), sourceVerification: "NOT_RUN", deployedAt: new Date().toISOString(), rpcUrl: rpc, canary: "NOT_RUN",
  notes: "Deployed under explicit authorisation. Public checkout stays disabled until verification and the canary pass.",
});
log(`Mainnet CotallyOrders ${rc.contractAddress}. Next: npm run verify:testnet -- --mainnet, then run the canary (docs: DEPLOYMENT.md §Mainnet canary).`);
