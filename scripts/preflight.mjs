// npm run preflight — evidence-based release gate evaluation. Never advances a gate because code exists;
// only recorded, real results count. Writes evidence/release-status.json and evidence/blockers.json.
import { readJson, writeJson, gitCommit, exists, r, log, testnetWaiver, codeChangedSince, independentReview } from "./lib/common.mjs";
import { releaseStatusSchema } from "../packages/shared/dist/index.js";

const { sha, dirty } = gitCommit();
const tests = await readJson("evidence/local/test-results.json");
const security = await readJson("evidence/local/security.json");
const probe = await readJson("evidence/local/qie-rpc-probe.json");
const tnDeploy = await readJson("evidence/testnet/deployments.json");
const tnTx = await readJson("evidence/testnet/transactions.json");
const tnBal = await readJson("evidence/testnet/balance-reconciliation.json");
const tnVerify = await readJson("evidence/testnet/verification.json");
const readiness = await readJson("evidence/mainnet/readiness.json");
const mainnet = await readJson("packages/chain/deployments/mainnet.json");
const pages = await readJson("evidence/cloudflare/pages-deploy.json");
const api = await readJson("evidence/cloudflare/api-deploy.json");
const ci = await readJson("evidence/ci/remote-ci.json");

const checks = [];
const add = (id, description, status, evidence, detail) => checks.push({ id, description, status, ...(evidence ? { evidence } : {}), ...(detail ? { detail } : {}) });
const step = (name) => tests?.steps?.find((s) => s.step === name);
for (const name of ["build", "typecheck", "lint", "test:contracts", "test:unit", "test:integration", "test:e2e"]) {
  const s = step(name);
  add(`local.${name}`, `npm ${name}`, s ? s.status : "NOT_RUN", "evidence/local/test-results.json", s ? `exit ${s.exitCode} ${JSON.stringify(s.counts)}` : "run npm run test:all");
}
// Evidence is current if no code changed between the tested commit and HEAD (evidence/ and docs/ excluded).
let codeChanged = ["(unknown)"];
if (tests?.sourceCommit && !tests.workingTreeDirty) {
  try {
    const { execFileSync } = await import("node:child_process");
    codeChanged = execFileSync("git", ["diff", "--name-only", tests.sourceCommit, "HEAD", "--", ".", ":(exclude)evidence", ":(exclude)docs", ":(exclude)*.md"], { cwd: r(), encoding: "utf8" }).split("\n").filter(Boolean);
  } catch {
    codeChanged = ["(git diff failed)"];
  }
}
const testsCurrent = codeChanged.length === 0;
add("local.results-current", "Test evidence recorded for the current code (docs/evidence-only commits allowed)", tests ? (testsCurrent ? "PASS" : "FAIL") : "NOT_RUN", "evidence/local/test-results.json", tests ? `tested ${tests.sourceCommit}${tests.workingTreeDirty ? " (dirty tree)" : ""}; HEAD ${sha}; code changed since: ${codeChanged.length ? codeChanged.slice(0, 5).join(", ") : "none"}` : undefined);
add("security.solhint", "Solhint", security?.tools?.solhint?.status ?? "NOT_RUN", "evidence/local/security.json");
add("security.slither", "Slither static analysis (no High/Medium in CotallyOrders)", security?.tools?.slither?.status ?? "NOT_RUN", "evidence/local/security.json");
add("security.npm-audit", "No high/critical advisories in shipped dependencies", security?.tools?.npmAudit?.status ?? "NOT_RUN", "evidence/local/security.json");
add("security.findings", "No open Critical/High in docs/security/FINDINGS.md", (await exists(r("docs/security/FINDINGS.md"))) ? (readiness?.checks?.find((c) => c.id === "no-open-critical-high")?.status ?? "NOT_RUN") : "FAIL", "docs/security/FINDINGS.md");
const review = await independentReview();
add("external.independent-audit", "External security review of the contract (recorded sign-off; a limited review is not an audit)", review.state === "SIGNED_OFF" ? "PASS" : "BLOCKED", "docs/decisions/independent-review.json", review.state === "WAIVED" ? `${review.detail}. Mainnet may proceed under the owner's waiver; this check stays BLOCKED because no review happened.` : review.state === "OWNER_ACCEPTED" ? `${review.detail}. This check stays BLOCKED because the reviewer did not review that change.` : review.detail);
add("testnet.rpc", "QIE Testnet RPC reachable from the release environment", probe?.testnet?.reachable ? "PASS" : "FAIL", "evidence/local/qie-rpc-probe.json", probe?.testnet?.reachable ? `chain ${probe.testnet.eth_chainId}` : `unreachable at ${probe?.testnet?.checkedAt ?? "?"}: ${JSON.stringify(probe?.testnet?.eth_chainId)}`);
add("testnet.deploy", "Receipt-verified Testnet deployment", tnDeploy?.status === "PASS" ? "PASS" : tnDeploy?.status === "BLOCKED" ? "BLOCKED" : "NOT_RUN", "evidence/testnet/deployments.json", tnDeploy?.reason);
add("testnet.lifecycle", "Testnet success / failed-minimum / failed-acceptance / adversarial lifecycle", tnTx?.status === "PASS" && tnBal?.status === "PASS" ? "PASS" : tnTx?.status === "FAIL" ? "FAIL" : tnTx?.status === "BLOCKED" ? "BLOCKED" : "NOT_RUN", "evidence/testnet/transactions.json");
add("testnet.source-verification", "Explorer source verification (Testnet)", tnVerify?.status === "VERIFIED" ? "PASS" : tnVerify?.status === "BLOCKED" ? "BLOCKED" : "NOT_RUN", "evidence/testnet/verification.json");
const waiver = await testnetWaiver();
add("mainnet.fork-rehearsal", "Lifecycle on a local Mainnet fork with real QUSDC (not a Mainnet or Testnet result)", (await readJson("evidence/mainnet/fork-rehearsal.json"))?.status ?? "NOT_RUN", "evidence/mainnet/fork-rehearsal.json", waiver.detail);
add("mainnet.readiness", "Read-only Mainnet preflight", readiness ? (readiness.status === "MAINNET_CANDIDATE" ? "PASS" : "BLOCKED") : "NOT_RUN", "evidence/mainnet/readiness.json");
add("mainnet.deploy", "Authorised Mainnet deployment", mainnet?.status === "DEPLOYED" ? "PASS" : "NOT_RUN", "packages/chain/deployments/mainnet.json");
add("mainnet.verification", "Mainnet source verification", mainnet?.sourceVerification === "VERIFIED" ? "PASS" : "NOT_RUN", "packages/chain/deployments/mainnet.json");
add("mainnet.canary", "Real-value QUSDC canary (settlement + refund)", mainnet?.canary === "PASS" ? "PASS" : "NOT_RUN", "packages/chain/deployments/mainnet.json");
add("cloudflare.api", "Worker API deployed", api?.status === "DEPLOYED" ? "PASS" : api?.status === "BLOCKED" ? "BLOCKED" : "NOT_RUN", "evidence/cloudflare/api-deploy.json");
add("cloudflare.pages", "Public frontend deployed", pages?.status === "DEPLOYED" ? "PASS" : pages?.status === "BLOCKED" ? "BLOCKED" : "NOT_RUN", "evidence/cloudflare/pages-deploy.json");
{
  // A recorded green run only counts while no code has changed since the commit it tested.
  const ciChanged = ci?.status === "PASS" && ci.headSha ? codeChangedSince(ci.headSha) : null;
  const ciCurrent = ciChanged !== null && ciChanged.length === 0;
  add("ci.remote", "GitHub Actions run completed successfully for the current code", ciCurrent ? "PASS" : "NOT_RUN", "evidence/ci/remote-ci.json",
    ciCurrent ? `${ci.runUrl} (commit ${ci.headSha.slice(0, 7)})` : ci?.status === "PASS" ? `recorded run ${ci.runUrl} tested ${String(ci.headSha).slice(0, 7)}; code changed since: ${ciChanged.slice(0, 3).join(", ")}` : "REMOTE_CI_NOT_RUN unless a real run is recorded");
}
for (const d of ["README.md", "ARCHITECTURE.md", "SECURITY.md", "TESTING.md", "DEPLOYMENT.md", "docs/ORIGINALITY.md", "docs/submission/SUBMISSION.md"]) add(`docs.${d}`, `${d} present`, (await exists(r(d))) ? "PASS" : "FAIL");

const pass = (prefix) => checks.filter((c) => c.id.startsWith(prefix)).every((c) => c.status === "PASS");
const is = (id) => checks.find((c) => c.id === id)?.status === "PASS";
const achieved = [];
const localReady = pass("local.") && is("security.solhint");
if (localReady) achieved.push("LOCAL_READY");
const testnetReady = localReady && (await exists(r("scripts/deploy-testnet.mjs"))) && (await exists(r("scripts/testnet-lifecycle.mjs")));
if (testnetReady) achieved.push("TESTNET_READY");
const testnetVerified = testnetReady && is("testnet.deploy") && is("testnet.lifecycle");
if (testnetVerified) achieved.push("TESTNET_VERIFIED");
// A waiver lets the Mainnet gate be evaluated without Testnet; TESTNET_VERIFIED itself is never claimed.
const candidate = testnetReady && (testnetVerified || waiver.waived) && pass("security.") && is("mainnet.readiness");
if (candidate) achieved.push("MAINNET_CANDIDATE");
const mainnetVerified = candidate && is("mainnet.deploy") && is("mainnet.verification") && is("mainnet.canary");
if (mainnetVerified) achieved.push("MAINNET_VERIFIED");
if (mainnetVerified && is("cloudflare.pages") && is("cloudflare.api") && pass("docs.")) achieved.push("SUBMISSION_READY");

const blocked = [];
if (!localReady) blocked.push({ gate: "LOCAL_READY", reason: "Local checks missing, failing or recorded for a different commit", missing: checks.filter((c) => (c.id.startsWith("local.") || c.id === "security.solhint") && c.status !== "PASS").map((c) => c.id), resumeCommand: "npm run test:all && npm run preflight", proofRequired: "evidence/local/test-results.json all PASS for HEAD" });
// A recorded owner waiver with a current fork rehearsal means the Testnet gate is WAIVED, not passed: it stays out of
// `achieved` and its checks stay BLOCKED, but it no longer holds the overall status back.
if (!testnetVerified && !waiver.waived)
  blocked.push({
    gate: "TESTNET_VERIFIED",
    reason: [!is("testnet.rpc") ? "QIE Testnet RPC unreachable from this machine at last probe" : null, "No authorised, faucet-funded Testnet deployer key; no Testnet deployment or lifecycle receipts exist"].filter(Boolean).join("; "),
    missing: ["QIE_TESTNET_DEPLOYER_PRIVATE_KEY (local .env only)", "Testnet QIE gas from https://www.qie.digital/faucet", ...(!is("testnet.rpc") ? ["reachable QIE Testnet RPC (or QIE_TESTNET_RPC_URL)"] : [])],
    resumeCommand: "npm run deploy:testnet && npm run verify:testnet && npm run smoke:testnet && npm run preflight",
    proofRequired: "chain-1983 receipts with status success, decoded events and exact balance reconciliation in evidence/testnet/*.json",
  });
if (!candidate) blocked.push({ gate: "MAINNET_CANDIDATE", reason: "Requires Testnet evidence or a recorded owner waiver with a current fork rehearsal, Slither PASS, no open High/Critical finding, read-only Mainnet preflight and an independent security review", missing: [...(testnetVerified || waiver.waived ? [] : ["Testnet evidence or a current waiver"]), ...(review.state === "SIGNED_OFF" || review.state === "WAIVED" || review.state === "OWNER_ACCEPTED" ? [] : ["independent security review sign-off or a recorded owner waiver"]), ...(is("security.slither") ? [] : ["Slither run (CI Ubuntu or local SLITHER_BIN)"])], resumeCommand: "npm run test:security && npm run prepare:mainnet && npm run preflight", proofRequired: "evidence/mainnet/readiness.json status MAINNET_CANDIDATE" });
if (!mainnetVerified) blocked.push({ gate: "MAINNET_VERIFIED", reason: "Mainnet deployment requires explicit human authorisation, real QIE gas and own QUSDC for the canary", missing: ["explicit written authorisation naming chain 1990, QUSDC, signer and commit", "QIE gas on the Mainnet deployer", "small own-funds QUSDC for canary"], resumeCommand: "MAINNET_DEPLOY_AUTHORIZATION='<phrase from prepare:mainnet>' npm run deploy:mainnet -- --broadcast", proofRequired: "chain-1990 deployment receipt, verified source, reconciled canary receipts" });
if (!achieved.includes("SUBMISSION_READY")) blocked.push({ gate: "SUBMISSION_READY", reason: "Needs MAINNET_VERIFIED plus live Cloudflare deployment and human review of the submission", missing: ["MAINNET_VERIFIED", "CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_D1_DATABASE_ID", "human submission on https://hackathon.qie.digital/"], resumeCommand: "npm run deploy:api && npm run deploy:pages && npm run preflight", proofRequired: "public URL, verified Mainnet contract, demo video produced by the team" });

const notRun = checks.filter((c) => c.status === "NOT_RUN").map((c) => c.id);
const status = releaseStatusSchema.parse({
  specVersion: "1.0",
  generatedAt: new Date().toISOString(),
  sourceCommit: sha,
  workingTreeClean: !dirty,
  achieved,
  overall: blocked.length ? "BLOCKED" : achieved.at(-1),
  blocked,
  notRun,
  checks,
});
// Recorded owner waivers (not passes). Added after validation so the shared schema stays unchanged.
status.waivedGates = [
  ...(!testnetVerified && waiver.waived ? [{ gate: "TESTNET_VERIFIED", detail: waiver.detail, record: "docs/decisions/testnet-waiver.json" }] : []),
  ...(review.state === "OWNER_ACCEPTED" ? [{ gate: "external.independent-audit", detail: review.detail, record: "docs/decisions/independent-review.json" }] : []),
];
await writeJson("evidence/release-status.json", status);

const inventory = [
  { requirement: "QIE_TESTNET_DEPLOYER_PRIVATE_KEY", why: "Signs Testnet deployment and lifecycle transactions", blocks: "deploy:testnet, smoke:testnet, verify:testnet", scope: "testnet", resolve: "Create a NEW Testnet-only wallet; put its key in .env (gitignored). Never reuse a Mainnet key.", resume: "npm run deploy:testnet", evidenceAfter: "evidence/testnet/deployments.json status PASS" },
  { requirement: "Testnet QIE gas", why: "Pays Testnet gas for ~40 transactions plus wallet top-ups", blocks: "deploy:testnet, smoke:testnet", scope: "testnet", resolve: "Request from https://www.qie.digital/faucet for the deployer address printed by deploy:testnet", resume: "npm run deploy:testnet", evidenceAfter: "deployer balance check passes" },
  { requirement: "Reachable QIE Testnet RPC", why: "rpc1testnet.qie.digital refused connections from this machine during the build session", blocks: "all Testnet operations", scope: "testnet", resolve: "Retry later, from another network, or set QIE_TESTNET_RPC_URL to another official endpoint", resume: "node scripts/probe-qie.mjs", evidenceAfter: "evidence/local/qie-rpc-probe.json testnet.reachable=true" },
  { requirement: "CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID", why: "Deploy Worker/D1 and Pages", blocks: "deploy:api, deploy:pages", scope: "testnet+mainnet hosting", resolve: "Create a scoped API token; run `npx wrangler d1 create cotally-testnet` to obtain the database id", resume: "npm run deploy:api && npm run deploy:pages", evidenceAfter: "evidence/cloudflare/*.json DEPLOYED with real URLs" },
  { requirement: "Remote CI run", why: "Cross-OS verification on GitHub-hosted runners", blocks: "ci.remote check", scope: "all", resolve: "Push the repository to GitHub (workflows are committed)", resume: "git push", evidenceAfter: "evidence/ci/remote-ci.json with run URL and conclusion=success" },
  { requirement: "Independent security review", why: "Automated tests and Slither are not an audit", blocks: "MAINNET_CANDIDATE", scope: "mainnet", resolve: "Engage an independent reviewer; record findings in docs/security/FINDINGS.md", resume: "npm run prepare:mainnet", evidenceAfter: "signed review notes" },
  { requirement: "Explicit Mainnet authorisation + Mainnet QIE gas + own QUSDC", why: "Irreversible real-value deployment and canary", blocks: "deploy:mainnet, canary", scope: "mainnet", resolve: "Human owner issues the exact phrase from prepare:mainnet; fund a dedicated deployer", resume: "npm run deploy:mainnet -- --broadcast", evidenceAfter: "packages/chain/deployments/mainnet.json DEPLOYED, canary PASS" },
];
await writeJson("evidence/blockers.json", { generatedAt: new Date().toISOString(), sourceCommit: sha, blockers: inventory });
for (const c of checks) log(`${c.status.padEnd(14)} ${c.id}${c.detail ? ` — ${c.detail}` : ""}`);
log(`\nAchieved: ${achieved.join(", ") || "none"}\nOverall: ${status.overall}`);
