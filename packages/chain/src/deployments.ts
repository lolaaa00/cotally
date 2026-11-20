import type { Address, Hex } from "viem";
import testnet from "../deployments/testnet.json" with { type: "json" };
import mainnet from "../deployments/mainnet.json" with { type: "json" };

export type DeploymentManifest = {
  environment: "local" | "testnet" | "mainnet";
  chainId: number;
  status: "NOT_DEPLOYED" | "DEPLOYED";
  contractAddress: Address | null;
  paymentToken: Address | null;
  paymentTokenKind: string;
  deploymentTransaction: Hex | null;
  deploymentBlock: number | null;
  tokenDeploymentTransaction: Hex | null;
  sourceCommit: string | null;
  compilerVersion: string | null;
  optimizer: { enabled: boolean; runs: number } | null;
  evmVersion: string | null;
  abiSha256: string | null;
  runtimeBytecodeSha256: string | null;
  constructorArgs: unknown[] | null;
  sourceVerification: "VERIFIED" | "NOT_VERIFIED" | "NOT_RUN" | "BLOCKED";
  deployedAt: string | null;
  rpcUrl: string | null;
  canary: "NOT_RUN" | "PASS" | "FAIL" | "BLOCKED";
  notes: string;
};

export const DEPLOYMENTS: Record<"testnet" | "mainnet", DeploymentManifest> = {
  testnet: testnet as DeploymentManifest,
  mainnet: mainnet as DeploymentManifest,
};
