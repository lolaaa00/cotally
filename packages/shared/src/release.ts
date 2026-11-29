import { z } from "zod";

/** Schema for evidence/release-status.json (release gates; see DEPLOYMENT.md and TESTING.md). */
export const RELEASE_GATES = [
  "LOCAL_READY",
  "TESTNET_READY",
  "TESTNET_VERIFIED",
  "MAINNET_CANDIDATE",
  "MAINNET_VERIFIED",
  "SUBMISSION_READY",
] as const;

export const checkResultSchema = z.object({
  id: z.string(),
  description: z.string(),
  status: z.enum(["PASS", "FAIL", "BLOCKED", "NOT_RUN", "NOT_APPLICABLE"]),
  evidence: z.string().optional(),
  detail: z.string().optional(),
});

export const releaseStatusSchema = z.object({
  specVersion: z.literal("1.0"),
  generatedAt: z.string(),
  sourceCommit: z.string().nullable(),
  workingTreeClean: z.boolean(),
  achieved: z.array(z.enum(RELEASE_GATES)),
  overall: z.union([z.enum(RELEASE_GATES), z.literal("BLOCKED")]),
  blocked: z.array(
    z.object({
      gate: z.enum(RELEASE_GATES),
      reason: z.string(),
      missing: z.array(z.string()),
      resumeCommand: z.string(),
      proofRequired: z.string(),
    }),
  ),
  notRun: z.array(z.string()),
  checks: z.array(checkResultSchema),
});
export type ReleaseStatus = z.infer<typeof releaseStatusSchema>;
