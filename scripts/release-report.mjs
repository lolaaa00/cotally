// npm run release:report — human-readable report generated ONLY from evidence/release-status.json.
import { writeFile } from "node:fs/promises";
import { readJson, r, log, fail } from "./lib/common.mjs";

const s = await readJson("evidence/release-status.json");
if (!s) fail("Run npm run preflight first.");
const tests = await readJson("evidence/local/test-results.json");
const lines = [
  "# COTALLY release report",
  "",
  `Generated ${s.generatedAt} from \`evidence/release-status.json\` · commit \`${s.sourceCommit}\`${s.workingTreeClean ? "" : " (uncommitted changes present)"}`,
  "",
  `**Overall:** ${s.overall} · **Achieved gates:** ${s.achieved.join(", ") || "none"}`,
  ...(s.waivedGates?.length ? ["", ...s.waivedGates.map((w) => `**Waived (not passed):** ${w.gate}: ${w.detail} (${w.record})`)] : []),
  "",
  "## Checks",
  "",
  "| Status | Check | Detail |",
  "|---|---|---|",
  ...s.checks.map((c) => `| ${c.status} | ${c.description} | ${(c.detail ?? "").replace(/\|/g, "/")} |`),
  "",
  "## Local test counts",
  "",
  ...(tests?.steps ?? []).map((t) => `- ${t.step}: ${t.status} (${t.durationSec}s) ${JSON.stringify(t.counts)}`),
  "",
  "## Blocked gates and continuation",
  "",
  ...s.blocked.flatMap((b) => [`### ${b.gate}`, "", b.reason, "", `- Missing: ${b.missing.join("; ")}`, `- Resume: \`${b.resumeCommand}\``, `- Proof required: ${b.proofRequired}`, ""]),
  "## Not run",
  "",
  s.notRun.length ? s.notRun.map((x) => `- ${x}`).join("\n") : "- none",
  "",
  "_This report never upgrades a gate because code exists. Testnet mock-token evidence is not Mainnet evidence; automated checks are not an audit._",
  "",
];
await writeFile(r("evidence/RELEASE_REPORT.md"), lines.join("\n"));
log(`Wrote evidence/RELEASE_REPORT.md — overall ${s.overall}`);
