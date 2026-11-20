// npm run verify:testnet — submit Standard-JSON source verification to the QIE Blockscout explorer
// (v7 API: /api/v2/smart-contracts/{address}/verification/via/standard-input), then poll the result.
import { readFile } from "node:fs/promises";
import { loadArtifact, readJson, writeJson, log, r } from "./lib/common.mjs";

const network = process.argv.includes("--mainnet") ? "mainnet" : "testnet";
const explorer = network === "mainnet" ? "https://mainnet.qie.digital" : "https://testnet.qie.digital";
const dep = await readJson(`packages/chain/deployments/${network}.json`);
const out = `evidence/${network}/verification.json`;
if (dep?.status !== "DEPLOYED") {
  await writeJson(out, { status: "BLOCKED", reason: `No ${network} deployment recorded`, resumeCommand: `npm run deploy:${network}` });
  log(`BLOCKED: no ${network} deployment`);
  process.exit(2);
}
const orders = await loadArtifact("CotallyOrders");
const token = await loadArtifact("MockQUSDC");
const bi = JSON.parse(await readFile(r("packages/contracts/artifacts/build-info", `${orders.buildInfoId}.json`), "utf8"));
const compiler = `v${bi.solcLongVersion}`;

async function submit(address, contractName, input) {
  const form = new FormData();
  form.set("compiler_version", compiler);
  form.set("contract_name", contractName);
  form.set("autodetect_constructor_args", "true");
  form.set("license_type", "mit");
  form.set("files[0]", new Blob([JSON.stringify(input)], { type: "application/json" }), "input.json");
  const res = await fetch(`${explorer}/api/v2/smart-contracts/${address}/verification/via/standard-input`, { method: "POST", body: form, signal: AbortSignal.timeout(60_000) });
  return { http: res.status, body: (await res.text()).slice(0, 500) };
}
async function poll(address) {
  for (let i = 0; i < 20; i++) {
    const res = await fetch(`${explorer}/api/v2/smart-contracts/${address}`, { signal: AbortSignal.timeout(20_000) });
    if (res.ok) {
      const j = await res.json();
      if (j.is_verified || j.is_fully_verified) return { verified: true, name: j.name, compiler: j.compiler_version, fully: j.is_fully_verified ?? null };
    }
    await new Promise((res2) => setTimeout(res2, 6000));
  }
  return { verified: false };
}

const results = {};
for (const [label, address, name] of [
  ["CotallyOrders", dep.contractAddress, `${orders.inputSourceName}:CotallyOrders`],
  ...(network === "testnet" ? [["MockQUSDC", dep.paymentToken, `${token.inputSourceName}:MockQUSDC`]] : []),
]) {
  try {
    const s = await submit(address, name, bi.input);
    const p = await poll(address);
    results[label] = { address, submission: s, result: p, explorer: `${explorer}/address/${address}?tab=contract` };
    log(`${label}: ${p.verified ? "VERIFIED" : "NOT_VERIFIED"} (${s.http})`);
  } catch (e) {
    results[label] = { address, error: e.message };
  }
}
const allVerified = Object.values(results).every((x) => x.result?.verified);
await writeJson(out, { status: allVerified ? "VERIFIED" : "NOT_VERIFIED", explorer, compiler, checkedAt: new Date().toISOString(), results });
dep.sourceVerification = allVerified ? "VERIFIED" : "NOT_VERIFIED";
await writeJson(`packages/chain/deployments/${network}.json`, dep);
process.exit(allVerified ? 0 : 1);
