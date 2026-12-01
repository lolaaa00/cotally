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

/**
 * Explicit legacy transaction fields for QIE. QIE's eth_fillTransaction reverts when it has to estimate gas itself
 * (observed 2026-11-28 on rpc1mainnet: a valid CotallyOrders deployment reverted InvalidPaymentToken there while
 * eth_estimateGas succeeded), so viem must never be left to fill gas or fees. Gas gets a 20% margin.
 */
export async function explicitTxFields(pub, estimate, probe) {
  if (typeof estimate.from !== "string") throw new Error("explicitTxFields: estimate.from must be a plain address");
  const [gas, gasPrice, nonce, chainId] = await Promise.all([estimate(), pub.getGasPrice(), pub.getTransactionCount({ address: estimate.from, blockTag: "pending" }), pub.getChainId()]);
  const limit = (gas * 12n) / 10n;
  // Never trust an estimate alone: replay the exact call with the exact gas limit first (eth_call, nothing is sent).
  // On 2026-11-28 viem estimated a QUSDC transfer through QIE's eth_fillTransaction at 21,584 gas (needs ~52,200);
  // the transaction ran out of gas. Estimates must use a plain address so viem calls eth_estimateGas directly.
  if (probe) await pub.call({ account: estimate.from, ...probe, gas: limit });
  return { gas: limit, gasPrice, nonce, chainId, type: "legacy" };
}

/**
 * Does on-chain runtime bytecode equal the build artifact? Immutable slots (constructor-set values such as the token
 * and caps) are zeroed in the artifact, so they are masked in the on-chain code before comparing.
 */
export function runtimeMatchesArtifact(onchainHex, art) {
  const a = (art.deployedBytecode ?? "").replace(/^0x/, "").toLowerCase();
  const b = (onchainHex ?? "").replace(/^0x/, "").toLowerCase().split("");
  if (a.length !== b.length) return { match: false, reason: `length ${b.length / 2} bytes on chain vs ${a.length / 2} in artifact` };
  for (const refs of Object.values(art.immutableReferences ?? {})) for (const { start, length } of refs) for (let i = start * 2; i < (start + length) * 2; i++) b[i] = "0";
  const masked = b.join("");
  return masked === a ? { match: true } : { match: false, reason: "runtime bytecode differs from the build artifact outside immutable slots" };
}

/** `dirty` ignores evidence/, which the tooling itself rewrites; any code, config or manifest change still counts. */
export function gitCommit() {
  try {
    const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain", "--", ".", ":(exclude)evidence"], { cwd: ROOT, encoding: "utf8" }).trim().length > 0;
    return { sha, dirty };
  } catch {
    return { sha: null, dirty: true };
  }
}

/** Code files changed between a recorded commit and HEAD (docs/evidence excluded). Non-empty = evidence is stale. */
export function codeChangedSince(sha) {
  try {
    return execFileSync("git", ["diff", "--name-only", sha, "HEAD", "--", ".", ":(exclude)evidence", ":(exclude)docs", ":(exclude)*.md"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  } catch {
    return ["(git diff failed)"];
  }
}

/** A Testnet waiver is a recorded owner decision. It never turns Testnet into PASS and needs a current, clean fork rehearsal. */
export async function testnetWaiver() {
  const w = await readJson("docs/decisions/testnet-waiver.json");
  const f = await readJson("evidence/mainnet/fork-rehearsal.json");
  if (w?.status !== "WAIVED") return { waived: false, detail: "no recorded owner waiver" };
  if (f?.status !== "PASS" || f.workingTreeDirty || !f.sourceCommit) return { waived: false, detail: "waiver recorded, but no clean passing Mainnet-fork rehearsal" };
  const changed = codeChangedSince(f.sourceCommit);
  if (changed.length) return { waived: false, detail: `fork rehearsal is stale: ${changed.slice(0, 3).join(", ")}` };
  return { waived: true, detail: `owner waiver ${w.decidedAt}; fork rehearsal PASS at ${f.sourceCommit}` };
}

/** Caps used for local, Testnet and fork lifecycle deployments: high enough never to bind in those tests. */
export const LOCAL_CAPS = [10n ** 24n, 10n ** 24n];

/** Mainnet exposure caps from docs/decisions/exposure-caps.json. Only an APPROVED record is usable for a broadcast. */
export async function exposureCaps() {
  const d = await readJson("docs/decisions/exposure-caps.json");
  if (!d) return { approved: false, args: null, detail: "no exposure-cap decision (docs/decisions/exposure-caps.json)" };
  let order, total;
  try { order = BigInt(d.maxOrderDeposit); total = BigInt(d.maxTotalLiabilities); } catch { return { approved: false, args: null, detail: "caps are not integers in token base units" }; }
  if (order <= 0n || total < order) return { approved: false, args: null, detail: "invalid caps: need 0 < maxOrderDeposit <= maxTotalLiabilities" };
  const human = `maxOrderDeposit=${order} maxTotalLiabilities=${total}`;
  if (d.status !== "APPROVED" || !d.approvedAt || !d.ownerWords) return { approved: false, args: [order, total], detail: `caps ${d.status ?? "unset"}, not approved by the owner (${human})` };
  return { approved: true, args: [order, total], detail: `approved ${d.approvedAt}: ${human}` };
}

/**
 * Independent review gate. Reads docs/decisions/independent-review.json:
 *  - SIGNED_OFF counts only with a named reviewer, a reviewed commit, the reviewer's own sign-off words, a scope that
 *    includes the contract's security, and no contract source change since the reviewed commit.
 *  - WAIVED is an owner risk decision in the owner's own words. It never becomes PASS and is reported as "no review".
 * Anything else (including PENDING_OWNER_DECISION) blocks Mainnet.
 */
export async function independentReview() {
  const rv = await readJson("docs/decisions/independent-review.json");
  if (!rv) return { state: "NONE", detail: "no review record (docs/decisions/independent-review.json)" };
  if (rv.status === "SIGNED_OFF") {
    const so = rv.signOff ?? {};
    const missing = [!rv.reviewer && "reviewer", !rv.reviewedCommit && "reviewedCommit", !so.reviewerWords && "signOff.reviewerWords", !so.date && "signOff.date", !(rv.scope ?? []).includes("contract-security") && "scope contract-security"].filter(Boolean);
    if (missing.length) return { state: "INVALID", detail: `sign-off record incomplete: ${missing.join(", ")}` };
    let changed;
    try {
      changed = execFileSync("git", ["diff", "--name-only", rv.reviewedCommit, "HEAD", "--", "packages/contracts/contracts", "packages/contracts/hardhat.config.ts", "packages/contracts/package.json", "package-lock.json"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
    } catch {
      changed = ["(git diff failed)"];
    }
    if (changed.length) {
      // A post-review lockfile change the reviewer did not see can be accepted by the owner, in the owner's own words.
      // It is bound to the exact lockfile bytes and to package-lock.json alone (contract source and compiler config
      // must still be unchanged). It is reported as an owner acceptance, never as reviewer approval or a PASS.
      if (changed.length === 1 && changed[0] === "package-lock.json") {
        const lockSha = createHash("sha256").update(await readFile(r("package-lock.json"))).digest("hex");
        const acc = (rv.postReviewChanges ?? []).find((x) => x.lockfileSha256 === lockSha);
        const oa = acc?.ownerAcceptance ?? {};
        if (acc && oa.ownerWords && oa.decidedAt)
          return { state: "OWNER_ACCEPTED", detail: `limited external review (not an audit) signed off by ${rv.reviewer} at ${String(rv.reviewedCommit).slice(0, 7)}; later change to package-lock.json (${acc.summary}) was NOT reviewed and was accepted by the owner on ${oa.decidedAt}` };
      }
      return { state: "STALE", detail: `contract source, compiler config or dependencies changed since reviewed commit ${String(rv.reviewedCommit).slice(0, 7)}: ${changed.join(", ")}` };
    }
    const renewed = rv.renewal?.date && rv.renewal?.reviewerWords ? `, renewed ${rv.renewal.date}` : "";
    return { state: "SIGNED_OFF", detail: `${rv.kind ? "limited external review (not an audit), " : ""}signed off by ${rv.reviewer} on ${so.date}${renewed} at ${String(rv.reviewedCommit).slice(0, 7)}; source, compiler config and lockfile unchanged since` };
  }
  if (rv.status === "WAIVED") {
    const w = rv.ownerWaiver ?? {};
    if (!w.ownerWords || !w.decidedAt) return { state: "INVALID", detail: "waiver record lacks the owner's own words or date" };
    return { state: "WAIVED", detail: `NO independent security review. Owner accepted the risk on ${w.decidedAt}` };
  }
  return { state: "PENDING", detail: `review record status ${rv.status}: ${rv.pendingReason ?? "awaiting reviewer sign-off or owner decision"}` };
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
