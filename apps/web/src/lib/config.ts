import { DEPLOYMENTS, MAINNET_QUSDC_ADDRESS, NETWORKS, QIE_MAINNET_ID, QIE_TESTNET_ID, LOCAL_CHAIN_ID, type SupportedChainId } from "@cotally/chain";
import { isAddress, type Address } from "viem";

/**
 * Public, build-time configuration. Only NEXT_PUBLIC_* values are read here and none are secret.
 * Next.js inlines each variable only when referenced literally, so every read is spelled out.
 */
const env = {
  defaultChainId: process.env.NEXT_PUBLIC_DEFAULT_CHAIN_ID,
  testnetRpc: process.env.NEXT_PUBLIC_TESTNET_RPC_URL,
  mainnetRpc: process.env.NEXT_PUBLIC_MAINNET_RPC_URL,
  localRpc: process.env.NEXT_PUBLIC_LOCAL_RPC_URL,
  testnetOrders: process.env.NEXT_PUBLIC_TESTNET_ORDERS_ADDRESS,
  testnetToken: process.env.NEXT_PUBLIC_TESTNET_TOKEN_ADDRESS,
  testnetBlock: process.env.NEXT_PUBLIC_TESTNET_DEPLOYMENT_BLOCK,
  mainnetOrders: process.env.NEXT_PUBLIC_MAINNET_ORDERS_ADDRESS,
  mainnetQusdc: process.env.NEXT_PUBLIC_MAINNET_QUSDC_ADDRESS,
  mainnetBlock: process.env.NEXT_PUBLIC_MAINNET_DEPLOYMENT_BLOCK,
  mainnetEnabled: process.env.NEXT_PUBLIC_MAINNET_CHECKOUT_ENABLED,
  testnetEnabled: process.env.NEXT_PUBLIC_ENABLE_TESTNET,
  localEnabled: process.env.NEXT_PUBLIC_ENABLE_LOCAL_CHAIN,
  localOrders: process.env.NEXT_PUBLIC_LOCAL_ORDERS_ADDRESS,
  localToken: process.env.NEXT_PUBLIC_LOCAL_TOKEN_ADDRESS,
  apiBase: process.env.NEXT_PUBLIC_API_BASE_URL,
  explorerTestnet: process.env.NEXT_PUBLIC_EXPLORER_TESTNET_URL,
  explorerMainnet: process.env.NEXT_PUBLIC_EXPLORER_MAINNET_URL,
};

const addr = (v: string | null | undefined): Address | null => (v && isAddress(v) ? (v as Address) : null);

export type ChainDeployment = {
  chainId: SupportedChainId;
  label: string;
  rpcUrl: string;
  explorerUrl: string | null;
  ordersAddress: Address | null;
  tokenAddress: Address | null;
  deploymentBlock: bigint;
  /** Financial actions may be offered (still subject to runtime bytecode/token verification). */
  financialActionsEnabled: boolean;
  disabledReason: string | null;
  isProductionValue: boolean;
};

function testnet(): ChainDeployment {
  const m = DEPLOYMENTS.testnet;
  const orders = addr(env.testnetOrders) ?? addr(m.contractAddress);
  const token = addr(env.testnetToken) ?? addr(m.paymentToken);
  return {
    chainId: QIE_TESTNET_ID,
    label: NETWORKS[QIE_TESTNET_ID].label,
    rpcUrl: env.testnetRpc || NETWORKS[QIE_TESTNET_ID].chain.rpcUrls.default.http[0]!,
    explorerUrl: env.explorerTestnet || NETWORKS[QIE_TESTNET_ID].chain.blockExplorers?.default.url || null,
    ordersAddress: orders,
    tokenAddress: token,
    deploymentBlock: BigInt(env.testnetBlock || m.deploymentBlock || 0),
    financialActionsEnabled: Boolean(orders && token),
    disabledReason: orders && token ? null : "COTALLY has not been deployed to QIE Testnet in this build. Financial actions are disabled.",
    isProductionValue: false,
  };
}

function mainnet(): ChainDeployment {
  const m = DEPLOYMENTS.mainnet;
  const orders = addr(env.mainnetOrders) ?? addr(m.contractAddress);
  const configuredToken = addr(env.mainnetQusdc) ?? MAINNET_QUSDC_ADDRESS;
  let reason: string | null = null;
  if (configuredToken.toLowerCase() !== MAINNET_QUSDC_ADDRESS.toLowerCase()) reason = "Configured Mainnet token is not the official QUSDC address. Mainnet disabled.";
  else if (!orders) reason = "COTALLY is not yet deployed on QIE Mainnet in this build, so no real-value checkout is available.";
  else if (env.mainnetEnabled !== "true") reason = "Mainnet checkout is disabled until deployment verification and the real-value canary have passed.";
  return {
    chainId: QIE_MAINNET_ID,
    label: NETWORKS[QIE_MAINNET_ID].label,
    rpcUrl: env.mainnetRpc || NETWORKS[QIE_MAINNET_ID].chain.rpcUrls.default.http[0]!,
    explorerUrl: env.explorerMainnet || NETWORKS[QIE_MAINNET_ID].chain.blockExplorers?.default.url || null,
    ordersAddress: orders,
    tokenAddress: MAINNET_QUSDC_ADDRESS,
    deploymentBlock: BigInt(env.mainnetBlock || m.deploymentBlock || 0),
    financialActionsEnabled: reason === null,
    disabledReason: reason,
    isProductionValue: true,
  };
}

function local(): ChainDeployment | null {
  if (env.localEnabled !== "true") return null;
  const orders = addr(env.localOrders);
  const token = addr(env.localToken);
  return {
    chainId: LOCAL_CHAIN_ID,
    label: NETWORKS[LOCAL_CHAIN_ID].label,
    rpcUrl: env.localRpc || "http://127.0.0.1:8545",
    explorerUrl: null,
    ordersAddress: orders,
    tokenAddress: token,
    deploymentBlock: 0n,
    financialActionsEnabled: Boolean(orders && token),
    disabledReason: orders && token ? null : "Local contracts are not configured (run npm run deploy:local).",
    isProductionValue: false,
  };
}

const localDep = local();
// Production (Mainnet) builds set NEXT_PUBLIC_ENABLE_TESTNET=false so the public site never offers chain 1983.
const testnetDep = env.testnetEnabled === "false" ? null : testnet();
export const DEPLOYMENT_BY_CHAIN: Partial<Record<SupportedChainId, ChainDeployment>> = {
  ...(testnetDep ? { [QIE_TESTNET_ID]: testnetDep } : {}),
  [QIE_MAINNET_ID]: mainnet(),
  ...(localDep ? { [LOCAL_CHAIN_ID]: localDep } : {}),
};

export const ENABLED_CHAIN_IDS = Object.keys(DEPLOYMENT_BY_CHAIN).map(Number) as SupportedChainId[];

const requestedDefault = Number(env.defaultChainId || (localDep ? LOCAL_CHAIN_ID : testnetDep ? QIE_TESTNET_ID : QIE_MAINNET_ID));
export const DEFAULT_CHAIN_ID: SupportedChainId = (ENABLED_CHAIN_IDS as number[]).includes(requestedDefault) ? (requestedDefault as SupportedChainId) : (ENABLED_CHAIN_IDS[0] ?? QIE_MAINNET_ID);

export const API_BASE_URL: string | null = env.apiBase ? env.apiBase.replace(/\/$/, "") : null;

export function deploymentFor(chainId: number | undefined): ChainDeployment | null {
  if (chainId == null) return null;
  return DEPLOYMENT_BY_CHAIN[chainId as SupportedChainId] ?? null;
}

export function explorerTx(chainId: number, hash: string): string | null {
  const d = deploymentFor(chainId);
  return d?.explorerUrl ? `${d.explorerUrl}/tx/${hash}` : null;
}
export function explorerAddress(chainId: number, a: string): string | null {
  const d = deploymentFor(chainId);
  return d?.explorerUrl ? `${d.explorerUrl}/address/${a}` : null;
}

export function tokenSymbol(chainId: number): string {
  return NETWORKS[chainId as SupportedChainId]?.tokenSymbol ?? "TOKEN";
}
