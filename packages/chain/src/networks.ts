import { defineChain, type Address, type Chain } from "viem";

/** Official QUSDC on QIE Mainnet. Verified read-only on 2026-11-20 (decimals 6, symbol QUSDC). */
export const MAINNET_QUSDC_ADDRESS = "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5" as const satisfies Address;

export const QIE_TESTNET_ID = 1983;
export const QIE_MAINNET_ID = 1990;
export const LOCAL_CHAIN_ID = 31337;
export type SupportedChainId = typeof QIE_TESTNET_ID | typeof QIE_MAINNET_ID | typeof LOCAL_CHAIN_ID;

const qieNative = { name: "QIE", symbol: "QIE", decimals: 18 } as const;

export const qieTestnet: Chain = defineChain({
  id: QIE_TESTNET_ID,
  name: "QIE Testnet",
  nativeCurrency: qieNative,
  rpcUrls: { default: { http: ["https://rpc1testnet.qie.digital/"] } },
  blockExplorers: { default: { name: "QIE Testnet Explorer", url: "https://testnet.qie.digital" } },
  testnet: true,
});

export const qieMainnet: Chain = defineChain({
  id: QIE_MAINNET_ID,
  name: "QIE Mainnet",
  nativeCurrency: qieNative,
  rpcUrls: { default: { http: ["https://rpc1mainnet.qie.digital/"] } },
  blockExplorers: { default: { name: "QIE Mainnet Explorer", url: "https://mainnet.qie.digital" } },
});

export const localChain: Chain = defineChain({
  id: LOCAL_CHAIN_ID,
  name: "Local Hardhat",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
  testnet: true,
});

export type NetworkKind = "local" | "testnet" | "mainnet";

export type NetworkInfo = {
  kind: NetworkKind;
  chain: Chain;
  label: string;
  tokenSymbol: string;
  tokenLabel: string;
  tokenDecimals: 6;
  isProductionValue: boolean;
};

export const NETWORKS: Record<SupportedChainId, NetworkInfo> = {
  [QIE_TESTNET_ID]: {
    kind: "testnet",
    chain: qieTestnet,
    label: "QIE Testnet",
    tokenSymbol: "mQUSDC",
    tokenLabel: "MockQUSDC — test token, no value",
    tokenDecimals: 6,
    isProductionValue: false,
  },
  [QIE_MAINNET_ID]: {
    kind: "mainnet",
    chain: qieMainnet,
    label: "QIE Mainnet",
    tokenSymbol: "QUSDC",
    tokenLabel: "QUSDC — USDC bridged to QIE (not Circle-issued native USDC)",
    tokenDecimals: 6,
    isProductionValue: true,
  },
  [LOCAL_CHAIN_ID]: {
    kind: "local",
    chain: localChain,
    label: "Local development chain",
    tokenSymbol: "mQUSDC",
    tokenLabel: "MockQUSDC — local test token",
    tokenDecimals: 6,
    isProductionValue: false,
  },
};

export function isSupportedChainId(id: number): id is SupportedChainId {
  return id === QIE_TESTNET_ID || id === QIE_MAINNET_ID || id === LOCAL_CHAIN_ID;
}

export function explorerTxUrl(chainId: number, hash: string): string | null {
  if (!isSupportedChainId(chainId)) return null;
  const base = NETWORKS[chainId].chain.blockExplorers?.default.url;
  return base ? `${base}/tx/${hash}` : null;
}

export function explorerAddressUrl(chainId: number, address: string): string | null {
  if (!isSupportedChainId(chainId)) return null;
  const base = NETWORKS[chainId].chain.blockExplorers?.default.url;
  return base ? `${base}/address/${address}` : null;
}
