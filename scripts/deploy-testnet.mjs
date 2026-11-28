// npm run deploy:testnet — deploy MockQUSDC + CotallyOrders to QIE Testnet (1983).
// Requires QIE_TESTNET_DEPLOYER_PRIVATE_KEY in .env (local only) and faucet-funded native QIE.
import { getAddress, encodeDeployData, formatEther } from "viem";
import { loadEnvFile, loadArtifact, buildInfo, gitCommit, writeJson, readJson, log, fail, sha256, LOCAL_CAPS } from "./lib/common.mjs";
import { testnetSigner, clients, writeBlocked, TESTNET_RPC, resolveTestnetRpc } from "./lib/testnet.mjs";

await loadEnvFile();
await resolveTestnetRpc();
let key;
try {
  key = testnetSigner();
} catch (e) {
  fail(e.message);
}
if (!key) {
  await writeBlocked("deploy:testnet", "No authorised Testnet deployer key configured", ["QIE_TESTNET_DEPLOYER_PRIVATE_KEY (in .env, local only)", "Testnet QIE from https://www.qie.digital/faucet"], "npm run deploy:testnet");
  process.exit(2);
}
const { pub, wallet } = clients(key);
const deployer = wallet.account.address;
let chainId;
try {
  chainId = await pub.getChainId();
} catch (e) {
  await writeBlocked("deploy:testnet", `QIE Testnet RPC unreachable at ${TESTNET_RPC()} (${e.shortMessage ?? e.message})`, ["reachable QIE Testnet RPC (set QIE_TESTNET_RPC_URL to an alternative official endpoint)"], "npm run deploy:testnet");
  process.exit(2);
}
if (chainId !== 1983) fail(`RPC reports chain ${chainId}; refusing to deploy (expected QIE Testnet 1983)`);

const token = await loadArtifact("MockQUSDC");
const orders = await loadArtifact("CotallyOrders");
const balance = await pub.getBalance({ address: deployer });
const gasPrice = await pub.getGasPrice();
const tokenGas = await pub.estimateGas({ account: deployer, data: encodeDeployData({ abi: token.abi, bytecode: token.bytecode, args: [deployer] }) });
const ordersGasUpper = 2_500_000n; // CotallyOrders needs the token address; bound by measured local deployment gas (~1.9M)
const needed = (tokenGas + ordersGasUpper + 2_000_000n) * gasPrice; // + funding of lifecycle wallets/mints
log(`Deployer ${deployer} | balance ${formatEther(balance)} QIE | gas price ${gasPrice} wei | estimated need ${formatEther(needed)} QIE`);
if (balance < needed) {
  await writeBlocked("deploy:testnet", `Deployer ${deployer} has ${formatEther(balance)} QIE; needs at least ~${formatEther(needed)} QIE`, [`Testnet QIE for ${deployer} from https://www.qie.digital/faucet`], "npm run deploy:testnet");
  process.exit(2);
}

const existing = await readJson("packages/chain/deployments/testnet.json");
if (existing?.status === "DEPLOYED" && !process.argv.includes("--redeploy")) {
  log(`Testnet deployment already recorded at ${existing.contractAddress}. Pass --redeploy to deploy a new instance.`);
  process.exit(0);
}

const tHash = await wallet.deployContract({ abi: token.abi, bytecode: token.bytecode, args: [deployer] });
log(`MockQUSDC tx ${tHash}`);
const tRec = await pub.waitForTransactionReceipt({ hash: tHash, timeout: 180_000 });
if (tRec.status !== "success" || !tRec.contractAddress) fail(`MockQUSDC deployment reverted (${tHash})`);
const decimals = await pub.readContract({ address: tRec.contractAddress, abi: token.abi, functionName: "decimals" });
if (decimals !== 6) fail("MockQUSDC decimals != 6");

const oHash = await wallet.deployContract({ abi: orders.abi, bytecode: orders.bytecode, args: [tRec.contractAddress, ...LOCAL_CAPS] });
log(`CotallyOrders tx ${oHash}`);
const oRec = await pub.waitForTransactionReceipt({ hash: oHash, timeout: 180_000 });
if (oRec.status !== "success" || !oRec.contractAddress) fail(`CotallyOrders deployment reverted (${oHash})`);
const code = await pub.getCode({ address: oRec.contractAddress });
if (!code || code === "0x") fail("No bytecode at deployed address");
const configuredToken = await pub.readContract({ address: oRec.contractAddress, abi: orders.abi, functionName: "paymentToken" });
if (configuredToken.toLowerCase() !== tRec.contractAddress.toLowerCase()) fail("paymentToken() mismatch");

const bi = await buildInfo();
const { sha, dirty } = gitCommit();
const manifest = {
  environment: "testnet",
  chainId: 1983,
  status: "DEPLOYED",
  contractAddress: getAddress(oRec.contractAddress),
  paymentToken: getAddress(tRec.contractAddress),
  paymentTokenKind: "MockQUSDC (test only)",
  deploymentTransaction: oHash,
  deploymentBlock: Number(oRec.blockNumber),
  tokenDeploymentTransaction: tHash,
  sourceCommit: sha,
  sourceTreeDirty: dirty,
  compilerVersion: bi.solcVersion,
  optimizer: bi.optimizer,
  evmVersion: bi.evmVersion,
  abiSha256: bi.abiSha256,
  creationBytecodeSha256: bi.creationBytecodeSha256,
  runtimeBytecodeSha256: sha256(code),
  constructorArgs: [getAddress(tRec.contractAddress), ...LOCAL_CAPS.map(String)],
  sourceVerification: "NOT_RUN",
  deployedAt: new Date().toISOString(),
  rpcUrl: TESTNET_RPC(),
  deployer,
  canary: "NOT_RUN",
  notes: "Receipt-verified deployment. MockQUSDC is a valueless test token.",
};
await writeJson("packages/chain/deployments/testnet.json", manifest);
await writeJson("evidence/testnet/deployments.json", { status: "PASS", manifest, receipts: { token: { hash: tHash, block: Number(tRec.blockNumber), status: tRec.status, gasUsed: tRec.gasUsed }, orders: { hash: oHash, block: Number(oRec.blockNumber), status: oRec.status, gasUsed: oRec.gasUsed } } });
log(`\nDeployed CotallyOrders ${manifest.contractAddress} (block ${manifest.deploymentBlock}).\nNext: npm run verify:testnet && npm run smoke:testnet`);
