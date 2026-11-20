// node scripts/run-all.mjs <script> — run an npm script in every workspace that defines it; fail if any fails.
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { r, npmCmd, isWin } from "./lib/common.mjs";
const script = process.argv[2];
const root = JSON.parse(await readFile(r("package.json"), "utf8"));
const results = [];
for (const ws of root.workspaces) {
  const pkg = JSON.parse(await readFile(r(ws, "package.json"), "utf8"));
  if (!pkg.scripts?.[script]) continue;
  console.log(`\n▶ ${ws}: npm run ${script}`);
  const res = spawnSync(npmCmd, ["run", script, "--workspace", ws], { cwd: r(), stdio: "inherit", shell: isWin });
  results.push({ ws, code: res.status });
}
console.log("\nSummary:");
for (const x of results) console.log(`  ${x.code === 0 ? "PASS" : "FAIL"}  ${x.ws}`);
process.exit(results.some((x) => x.code !== 0) ? 1 : 0);
