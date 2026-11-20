// npm run test:security — Solhint, Slither (if installed) and npm audit triage. Writes evidence/local/security.json.
// Slither is required in CI (Ubuntu). Locally, set SLITHER_BIN or put `slither` on PATH; otherwise it is NOT_RUN (never PASS).
import { spawnSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { r, npxCmd, npmCmd, isWin, writeJson, log } from "./lib/common.mjs";

const results = { generatedAt: new Date().toISOString(), tools: {} };
const run = (cmd, args, cwd = r()) => spawnSync(cmd, args, { cwd, encoding: "utf8", shell: isWin, maxBuffer: 64 * 1024 * 1024 });

// Solhint
const sh = run(npxCmd, ["solhint", "--max-warnings", "0", "contracts/**/*.sol"], r("packages/contracts"));
results.tools.solhint = { status: sh.status === 0 ? "PASS" : "FAIL", exitCode: sh.status, output: (sh.stdout + sh.stderr).split("\n").filter((l) => /warning|error/i.test(l)).slice(0, 50) };

// Slither
const slitherBin = process.env.SLITHER_BIN || "slither";
const probe = run(slitherBin, ["--version"]);
if (probe.status !== 0) {
  results.tools.slither = { status: "NOT_RUN", reason: "slither not installed (pip install slither-analyzer solc-select; solc-select install 0.8.28). Runs in Ubuntu CI." };
} else {
  const out = path.join(os.tmpdir(), `cotally-slither-${Date.now()}.json`);
  await rm(out, { force: true });
  run(slitherBin, ["contracts/CotallyOrders.sol", "--solc-remaps", "@openzeppelin/=../../node_modules/@openzeppelin/", "--solc-args", "--evm-version shanghai --optimize --optimize-runs 200", "--exclude-dependencies", "--json", out], r("packages/contracts"));
  try {
    const j = JSON.parse(await readFile(out, "utf8"));
    const det = j.results?.detectors ?? [];
    const ours = det.filter((d) => d.elements?.some((e) => e.source_mapping?.filename_relative?.includes("contracts/CotallyOrders.sol")) || d.first_markdown_element?.includes("CotallyOrders.sol"));
    const counts = {};
    for (const d of det) counts[d.impact] = (counts[d.impact] ?? 0) + 1;
    const blocking = ours.filter((d) => d.impact === "High" || d.impact === "Medium");
    results.tools.slither = {
      status: blocking.length ? "FAIL" : "PASS",
      version: probe.stdout.trim().split("\n").pop(),
      countsByImpact: counts,
      findings: det.map((d) => ({ check: d.check, impact: d.impact, confidence: d.confidence, inCotally: ours.includes(d), description: d.description.split("\n")[0].slice(0, 200) })),
      triage: {
        timestamp: "Accepted by design: deadlines use block.timestamp; validator skew of seconds is immaterial against >=60s windows (documented in docs/security/FINDINGS.md).",
        assembly: "Inside OpenZeppelin SafeERC20/StorageSlot (audited dependency).",
        "solc-version/pragma": "Informational; contracts pin 0.8.28 exactly; ranges are in OpenZeppelin dependencies.",
      },
    };
  } catch (e) {
    results.tools.slither = { status: "FAIL", reason: `Slither did not produce JSON: ${e.message}` };
  }
}

// npm audit (triaged: production-runtime highs block; dev-tooling findings are recorded for review)
const audit = run(npmCmd, ["audit", "--json"]);
try {
  const j = JSON.parse(audit.stdout);
  const v = j.metadata?.vulnerabilities ?? {};
  const prodAudit = JSON.parse(run(npmCmd, ["audit", "--omit=dev", "--json"]).stdout);
  const pv = prodAudit.metadata?.vulnerabilities ?? {};
  results.tools.npmAudit = {
    status: (pv.high ?? 0) + (pv.critical ?? 0) > 0 ? "FAIL" : "PASS",
    allDependencies: v,
    productionDependencies: pv,
    packages: Object.entries(j.vulnerabilities ?? {}).map(([name, x]) => ({ name, severity: x.severity, isDirect: x.isDirect, via: (x.via ?? []).map((y) => (typeof y === "string" ? y : y.title)).slice(0, 3), fixAvailable: Boolean(x.fixAvailable) })),
    policy: "High/critical in production (shipped) dependencies block release. Dev-only tooling findings are listed in docs/security/FINDINGS.md with disposition.",
  };
} catch {
  results.tools.npmAudit = { status: "NOT_RUN", reason: "npm audit failed to return JSON (registry unreachable?)" };
}

const statuses = Object.values(results.tools).map((t) => t.status);
results.status = statuses.includes("FAIL") ? "FAIL" : statuses.includes("NOT_RUN") ? "INCOMPLETE" : "PASS";
await writeJson("evidence/local/security.json", results);
for (const [k, t] of Object.entries(results.tools)) log(`${t.status.padEnd(8)} ${k}${t.reason ? ` — ${t.reason}` : ""}`);
log(`Security gate: ${results.status}`);
process.exit(results.status === "FAIL" ? 1 : 0);
