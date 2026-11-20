// Read-only probes of QIE Testnet and Mainnet. No transactions, no keys.
// Writes evidence/local/qie-rpc-probe.json. Usage: node scripts/probe-qie.mjs
import { createPublicClient, http, getAddress } from "viem";
import { qieTestnet, qieMainnet, MAINNET_QUSDC_ADDRESS, erc20Abi } from "../packages/chain/dist/index.js";
import { writeJson, log } from "./lib/common.mjs";
import { resolveTestnetRpc } from "./lib/testnet.mjs";

async function raw(url, method, params) {
  const t = Date.now();
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(20_000) });
    const j = await res.json();
    return { ok: !j.error, result: j.result, error: j.error?.message, ms: Date.now() - t };
  } catch (e) {
    return { ok: false, error: e.cause?.code ?? e.message, ms: Date.now() - t };
  }
}

async function probe(chain, rpc) {
  const out = { chainIdExpected: chain.id, rpc, checkedAt: new Date().toISOString() };
  const id = await raw(rpc, "eth_chainId", []);
  out.eth_chainId = id.ok ? Number(BigInt(id.result)) : { error: id.error };
  if (!id.ok) return { ...out, reachable: false };
  out.reachable = true;
  out.chainIdMatches = out.eth_chainId === chain.id;
  const bn = await raw(rpc, "eth_blockNumber", []);
  const head = BigInt(bn.result);
  out.headBlock = Number(head);
  const b1 = await raw(rpc, "eth_getBlockByNumber", [`0x${head.toString(16)}`, false]);
  await new Promise((r) => setTimeout(r, 6000));
  const bn2 = await raw(rpc, "eth_blockNumber", []);
  const head2 = BigInt(bn2.result);
  const b2 = await raw(rpc, "eth_getBlockByNumber", [`0x${head2.toString(16)}`, false]);
  if (b1.ok && b2.ok && head2 > head) out.observedSecondsPerBlock = Number(BigInt(b2.result.timestamp) - BigInt(b1.result.timestamp)) / Number(head2 - head);
  out.baseFeePerGas = b1.result?.baseFeePerGas;
  const gp = await raw(rpc, "eth_gasPrice", []);
  out.gasPriceWei = gp.ok ? BigInt(gp.result).toString() : null;
  // getLogs limits (address-filtered to a zero address: tests range limit without result-count limit)
  const zero = "0x0000000000000000000000000000000000000001";
  for (const span of [1000n, 9999n, 10000n, 10001n]) {
    const r = await raw(rpc, "eth_getLogs", [{ address: zero, fromBlock: `0x${(head - span).toString(16)}`, toBlock: `0x${head.toString(16)}` }]);
    out[`getLogs_range_${span}`] = r.ok ? "ok" : r.error;
  }
  // Opcode support via eth_call with init code (no state change)
  out.opcodes = {
    PUSH0_shanghai: (await raw(rpc, "eth_call", [{ data: "0x5f5ff3" }, "latest"])).ok,
    TSTORE_cancun: (await raw(rpc, "eth_call", [{ data: "0x600160005d5f5ff3" }, "latest"])).ok,
    MCOPY_cancun: (await raw(rpc, "eth_call", [{ data: "0x6000600060005e5f5ff3" }, "latest"])).ok,
  };
  return out;
}

const results = {
  note: "Read-only probes. Results reflect RPC behaviour at the time of the run only.",
  testnet: await probe(qieTestnet, (await resolveTestnetRpc()) ?? "https://rpc1testnet.qie.digital/"),
  mainnet: await probe(qieMainnet, "https://rpc1mainnet.qie.digital/"),
};

// QUSDC metadata (Mainnet, read-only)
try {
  const pub = createPublicClient({ chain: qieMainnet, transport: http("https://rpc1mainnet.qie.digital/", { timeout: 20_000, retryCount: 2 }) });
  const code = await pub.getCode({ address: MAINNET_QUSDC_ADDRESS });
  const [decimals, symbol, name] = await Promise.all([
    pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: erc20Abi, functionName: "decimals" }),
    pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: erc20Abi, functionName: "symbol" }),
    pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: erc20Abi, functionName: "name" }),
  ]);
  const totalSupply = await pub.readContract({ address: MAINNET_QUSDC_ADDRESS, abi: [{ type: "function", name: "totalSupply", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] }], functionName: "totalSupply" });
  const sels = { mint: "40c10f19", burn: "9dc29fac", DEFAULT_ADMIN_ROLE: "a217fddf", grantRole: "2f2ff15d", pause: "8456cb59", paused: "5c975abb", blacklist: "f9f92be4" };
  results.qusdc = {
    address: getAddress(MAINNET_QUSDC_ADDRESS),
    chainId: 1990,
    hasCode: Boolean(code && code !== "0x"),
    runtimeBytecodeBytes: code ? (code.length - 2) / 2 : 0,
    decimals,
    symbol,
    name,
    totalSupplyBaseUnits: totalSupply.toString(),
    selectorsPresentInBytecode: Object.fromEntries(Object.entries(sels).map(([k, s]) => [k, code?.includes(s) ?? false])),
    interpretation:
      "Selector presence is a heuristic: mint/burn and AccessControl admin functions indicate privileged issuer controls (consistent with a bridged token). Absence of a selector does not prove the capability is absent.",
    acceptedAsDeploymentDependency: decimals === 6 && Boolean(code && code !== "0x"),
  };
} catch (e) {
  results.qusdc = { error: e.shortMessage ?? e.message };
}

await writeJson("evidence/local/qie-rpc-probe.json", results);
log(JSON.stringify({ testnet: { reachable: results.testnet.reachable, chainId: results.testnet.eth_chainId }, mainnet: { reachable: results.mainnet.reachable, chainId: results.mainnet.eth_chainId }, qusdc: { decimals: results.qusdc.decimals, symbol: results.qusdc.symbol } }));
