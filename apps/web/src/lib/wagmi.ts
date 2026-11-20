import { createConfig, fallback, http, type CreateConnectorFn } from "wagmi";
import { injected } from "wagmi/connectors";
import { NETWORKS, type SupportedChainId } from "@cotally/chain";
import type { Chain } from "viem";
import { DEPLOYMENT_BY_CHAIN, ENABLED_CHAIN_IDS } from "./config";

/**
 * Wallets: EIP-6963 discovery is on (wagmi `multiInjectedProviderDiscovery`), so every announcing wallet —
 * including QIE Wallet (rdns `me.qiewallet`) — appears separately. QIE Wallet also injects `window.qie`
 * and may or may not own `window.ethereum`; it sets `isMetaMask = true`, so flags are never trusted.
 * We add an explicit connector targeting `window.qie` for builds where 6963 is unavailable.
 * No WalletConnect project ID, no hosted wallet SDK.
 */
type QieWindow = Window & { qie?: unknown };

const qieWalletConnector = injected({
  target: () => {
    if (typeof window === "undefined") return undefined;
    const provider = (window as QieWindow).qie;
    if (!provider) return undefined;
    return { id: "me.qiewallet", name: "QIE Wallet", provider: provider as never };
  },
  shimDisconnect: true,
});

const chains = ENABLED_CHAIN_IDS.map((id) => {
  const d = DEPLOYMENT_BY_CHAIN[id]!;
  const base = NETWORKS[id].chain;
  return { ...base, rpcUrls: { default: { http: [d.rpcUrl] } } } as Chain;
}) as [Chain, ...Chain[]];

const transports = Object.fromEntries(
  ENABLED_CHAIN_IDS.map((id) => {
    const d = DEPLOYMENT_BY_CHAIN[id]!;
    const extra = id === 1990 ? ["https://rpc2mainnet.qie.digital/", "https://rpc3mainnet.qie.digital/"] : [];
    return [id, fallback([http(d.rpcUrl, { retryCount: 2, timeout: 12_000 }), ...extra.map((u) => http(u, { retryCount: 1 }))])];
  }),
) as unknown as Record<SupportedChainId, ReturnType<typeof fallback>>;

const connectors: CreateConnectorFn[] = [qieWalletConnector, injected({ shimDisconnect: true })];

export const wagmiConfig = createConfig({
  chains,
  connectors,
  transports,
  multiInjectedProviderDiscovery: true,
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
