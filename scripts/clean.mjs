// Cross-platform clean (replaces rm -rf).
import { rm } from "node:fs/promises";
import { r } from "./lib/common.mjs";
const targets = ["apps/web/.next", "apps/web/out", "apps/api/dist", "packages/shared/dist", "packages/chain/dist", "packages/contracts/artifacts", "packages/contracts/cache", "packages/contracts/coverage", "test-results", "playwright-report"];
for (const t of targets) await rm(r(t), { recursive: true, force: true });
console.log(`Removed ${targets.length} build/test output paths.`);
