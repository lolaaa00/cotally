// npm run test:all — run every local gate and record real exit codes and counts in evidence/local/test-results.json.
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { r, npmCmd, isWin, writeJson, gitCommit, log } from "./lib/common.mjs";

const steps = [
  ["build", ["run", "build"]],
  ["typecheck", ["run", "typecheck"]],
  ["lint", ["run", "lint"]],
  ["test:contracts", ["run", "test:contracts"]],
  ["test:unit", ["run", "test", "--workspace=packages/shared", "--workspace=packages/chain", "--workspace=apps/api", "--workspace=apps/web"]],
  ["test:integration", ["run", "test:integration"]],
  ["test:security", ["run", "test:security"]],
  ["test:e2e", ["run", "test:e2e"]],
];
// Record source state BEFORE running: the steps themselves rewrite files under evidence/.
const { sha, dirty } = gitCommit();
const only = process.argv.slice(2);
const results = [];
for (const [name, args] of steps) {
  if (only.length && !only.includes(name)) continue;
  log(`\n▶ ${name}`);
  const t = Date.now();
  const res = spawnSync(npmCmd, args, { cwd: r(), encoding: "utf8", shell: isWin, maxBuffer: 256 * 1024 * 1024, env: { ...process.env, FORCE_COLOR: "0" } });
  const out = `${res.stdout}\n${res.stderr}`;
  process.stdout.write(out.split("\n").slice(-25).join("\n") + "\n");
  const counts = {};
  const m1 = out.match(/(\d+) passing/g);
  if (m1) counts.nodeTestPassing = m1.map((x) => Number(x.split(" ")[0])).reduce((a, b) => a + b, 0);
  const m2 = [...out.matchAll(/Tests\s+(\d+) passed(?: \((\d+)\))?/g)];
  if (m2.length) counts.vitestPassed = m2.reduce((a, x) => a + Number(x[1]), 0);
  const m3 = out.match(/(\d+) passed \(/);
  if (name === "test:e2e" && m3) counts.playwrightPassed = Number(m3[1]);
  const fails = out.match(/^\s*(\d+) (failing|failed)\s*$/gm);
  if (fails) counts.failed = fails.map((x) => Number(x.trim().split(" ")[0])).reduce((a, b) => a + b, 0);
  const lc = out.match(/Local lifecycle: (\d+)\/(\d+) checks passed, (\d+) confirmed/);
  if (lc) Object.assign(counts, { lifecycleChecksPassed: Number(lc[1]), lifecycleChecks: Number(lc[2]), lifecycleTransactions: Number(lc[3]) });
  results.push({ step: name, command: `npm ${args.join(" ")}`, exitCode: res.status, status: res.status === 0 ? "PASS" : "FAIL", durationSec: Math.round((Date.now() - t) / 1000), counts });
}
let e2eDetail = null;
try {
  const j = JSON.parse(await readFile(r("tests/e2e/.artifacts/results.json"), "utf8"));
  e2eDetail = j.stats;
} catch {}
await writeJson("evidence/local/test-results.json", { generatedAt: new Date().toISOString(), host: `${process.platform}-${process.arch} node ${process.version}`, sourceCommit: sha, workingTreeDirty: dirty, steps: results, playwrightStats: e2eDetail });
log("\nSummary:");
for (const x of results) log(`  ${x.status}  ${x.step} (${x.durationSec}s) ${JSON.stringify(x.counts)}`);
process.exit(results.some((x) => x.status !== "PASS") ? 1 : 0);
