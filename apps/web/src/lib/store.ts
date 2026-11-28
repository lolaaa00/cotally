"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_CHAIN_ID, ENABLED_CHAIN_IDS } from "./config";

/**
 * The one piece of persistent cross-page client state: which network the user is browsing.
 * Order and receipt pages ignore this and use the chain encoded in their URL.
 */
type NetworkState = { viewChainId: number; setViewChainId: (id: number) => void };

export const useNetworkStore = create<NetworkState>()(
  persist(
    (set) => ({
      viewChainId: DEFAULT_CHAIN_ID,
      setViewChainId: (id) => set({ viewChainId: (ENABLED_CHAIN_IDS as number[]).includes(id) ? id : DEFAULT_CHAIN_ID }),
    }),
    {
      name: "cotally:network",
      version: 1,
      // A stored network that this build no longer offers (e.g. Testnet on the Mainnet site) falls back to the default.
      merge: (persisted, current) => {
        const id = (persisted as Partial<NetworkState> | undefined)?.viewChainId;
        return { ...current, viewChainId: typeof id === "number" && (ENABLED_CHAIN_IDS as number[]).includes(id) ? id : DEFAULT_CHAIN_ID };
      },
    },
  ),
);
