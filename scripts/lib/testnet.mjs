import { createPublicClient, createWalletClient, http, keccak256, concat, toHex, parseEther, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { qieTestnet } from "../../packages/chain/dist/index.js";
import { writeJson, log } from "./common.mjs";

export const TESTNET_RPC = () => process.env.QIE_TESTNET_RPC_URL || "https://rpc1testnet.qie.digital/";

/**
 * Pick the first reachable qie.digital Testnet endpoint that reports chain 1983. Only rpc1testnet is documented by QIE; rpc2–5 are inferred. An explicitly configured
 * QIE_TESTNET_RPC_URL is tried first. (rpc1–3testnet timed out repeatedly on 2026-11-20; rpc4/5 answered.)
 */
export async function resolveTestnetRpc() {
  const candidates = [process.env.QIE_TESTNET_RPC_URL, ...[1, 2, 3, 4, 5].map((i) => `https://rpc${i}testnet.qie.digital/`)].filter(Boolean);
  for (const url of [...new Set(candidates)]) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }), signal: AbortSignal.timeout(8000) });
      const j = await res.json();
      if (j.result && Number(BigInt(j.result)) === 1983) {
        process.env.QIE_TESTNET_RPC_URL = url;
        log(`Using QIE Testnet RPC ${url}`);
        return url;
      }
    } catch {
      /* try next */
    }
  }
  return null;
}

export function testnetSigner() {
  const k = process.env.QIE_TESTNET_DEPLOYER_PRIVATE_KEY?.trim();
  if (!k) return null;
  if (!/^0x[0-9a-fA-F]{64}$/.test(k)) throw new Error("QIE_TESTNET_DEPLOYER_PRIVATE_KEY must be 0x + 64 hex characters (value not shown)");
  return k;
}

/** Deterministic auxiliary Testnet wallets derived from the deployer key. Never written to disk. */
export function deriveKeys(deployerKey, n = 6) {
  const keys = [deployerKey];
  for (let i = 1; i < n; i++) keys.push(keccak256(concat([deployerKey, toHex(`cotally-testnet-wallet-${i}`)])));
  return keys;
}

export function clients(key) {
  const chain = { ...qieTestnet, rpcUrls: { default: { http: [TESTNET_RPC()] } } };
  const transport = http(TESTNET_RPC(), { retryCount: 3, retryDelay: 1500, timeout: 30_000 });
  const pub = createPublicClient({ chain, transport });
  const wallet = key ? createWalletClient({ account: privateKeyToAccount(key), chain, transport }) : null;
  return { chain, pub, wallet };
}

export async function writeBlocked(op, reason, missing, resume) {
  const blocked = { status: "BLOCKED", operation: op, reason, missing, resumeCommand: resume, recordedAt: new Date().toISOString() };
  for (const f of ["deployments", "transactions", "balance-reconciliation", "verification"]) {
    await writeJson(`evidence/testnet/${f}.json`, { ...blocked, note: "No Testnet operation has been performed. Fields are populated only by real, receipt-verified runs." });
  }
  await (await import("node:fs/promises")).writeFile(
    new URL("../../evidence/testnet/summary.md", import.meta.url),
    `# QIE Testnet evidence\n\n- Status: **BLOCKED** (recorded ${blocked.recordedAt})\n- Operation: ${op}\n- Reason: ${reason}\n- Missing: ${missing.join("; ")}\n- Resume: \`${resume}\`\n\nNo Testnet deployment, transaction hash or explorer link exists yet. This file is regenerated from real receipts by \`npm run smoke:testnet\`.\n`,
  );
  log(`BLOCKED: ${reason}\n  missing: ${missing.join(", ")}\n  resume: ${resume}`);
}

export { parseEther, formatEther };
