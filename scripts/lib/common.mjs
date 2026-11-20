// Shared helpers for COTALLY scripts. Cross-platform: Node built-ins only (plus viem from the workspace).
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const r = (...p) => path.join(ROOT, ...p);
export const isWin = process.platform === "win32";
export const npxCmd = isWin ? "npx.cmd" : "npx";
export const npmCmd = isWin ? "npm.cmd" : "npm";

export async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/** Minimal .env parser (KEY=VALUE, # comments, optional quotes). Does not override existing process.env. */
export async function loadEnvFile(file = r(".env")) {
  if (!(await exists(file))) return {};
  const text = await readFile(file, "utf8");
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
  return out;
}

export const SECRET_KEYS = ["QIE_TESTNET_DEPLOYER_PRIVATE_KEY", "CLOUDFLARE_API_TOKEN", "QIE_MAINNET_DEPLOYER_PRIVATE_KEY", "RATE_LIMIT_SALT"];
/** Remove any secret values from a string before it is printed or written to evidence. */
export function redact(text) {
  let s = String(text);
  for (const k of SECRET_KEYS) {
    const v = process.env[k];
    if (v && v.length >= 8) s = s.split(v).join(`<${k}:redacted>`);
  }
  return s.replace(/0x[0-9a-fA-F]{64}(?=[^0-9a-fA-F]|$)/g, (m) => (SECRET_KEYS.some((k) => process.env[k]?.toLowerCase() === m.toLowerCase()) ? "<redacted-key>" : m));
}

export async function loadArtifact(name, file = `${name}.sol`) {
  const p = r("packages/contracts/artifacts/contracts", file, `${name}.json`);
  if (!(await exists(p))) throw new Error(`Artifact ${name} missing. Run: npm run build --workspace=packages/contracts`);
  return JSON.parse(await readFile(p, "utf8"));
}

export async function buildInfo() {
  const art = await loadArtifact("CotallyOrders");
  const bi = JSON.parse(await readFile(r("packages/contracts/artifacts/build-info", `${art.buildInfoId}.json`), "utf8"));
  const settings = bi.input.settings;
  return {
    solcVersion: bi.solcLongVersion ?? bi.solcVersion,
    optimizer: settings.optimizer,
    evmVersion: settings.evmVersion,
    abiSha256: sha256(JSON.stringify(art.abi)),
    creationBytecodeSha256: sha256(art.bytecode),
    deployedBytecodeSha256: sha256(art.deployedBytecode),
    immutableReferences: art.immutableReferences,
  };
}

export const sha256 = (s) => createHash("sha256").update(s).digest("hex");

export function gitCommit() {
  try {
    const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" }).trim().length > 0;
    return { sha, dirty };
  } catch {
    return { sha: null, dirty: true };
  }
}

export async function writeJson(rel, data) {
  const p = r(rel);
  await mkdir(path.dirname(p), { recursive: true });
  const body = JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n";
  await writeFile(p, redact(body));
  return p;
}

export async function readJson(rel, fallback = null) {
  const p = r(rel);
  if (!(await exists(p))) return fallback;
  return JSON.parse(await readFile(p, "utf8"));
}

export function log(...a) {
  console.log(redact(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x, (_k, v) => (typeof v === "bigint" ? v.toString() : v)))).join(" ")));
}

export function fail(msg, code = 1) {
  console.error(redact(`\n✖ ${msg}\n`));
  process.exit(code);
}

/** Spawn a long-running child process, prefixing its output. Returns the ChildProcess. */
export function startProcess(label, cmd, args, opts = {}) {
  const child = spawn(cmd, args, { cwd: opts.cwd ?? ROOT, env: { ...process.env, ...(opts.env ?? {}) }, shell: isWin, stdio: ["ignore", "pipe", "pipe"] });
  const pipe = (s) => s.on("data", (d) => !opts.quiet && process.stdout.write(redact(d.toString()).replace(/^/gm, `[${label}] `)));
  pipe(child.stdout);
  pipe(child.stderr);
  return child;
}

export async function waitFor(fn, { timeoutMs = 60_000, intervalMs = 500, label = "condition" } = {}) {
  const end = Date.now() + timeoutMs;
  let lastErr;
  while (Date.now() < end) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      lastErr = e;
    }
    await new Promise((res) => setTimeout(res, intervalMs));
  }
  throw new Error(`Timed out waiting for ${label}${lastErr ? `: ${lastErr.message}` : ""}`);
}

export async function rpcAlive(url) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }), signal: AbortSignal.timeout(3000) });
  const j = await res.json();
  return j.result ? Number(BigInt(j.result)) : null;
}

/** Hardhat's well-known public development accounts (NOT secrets; never fund on a public network). */
export const HARDHAT_KEYS = [
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
  "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba",
];
