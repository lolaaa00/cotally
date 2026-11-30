"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePublicClient } from "wagmi";
import type { Hash, PublicClient, TransactionReceipt } from "viem";
import { friendlyError, type FriendlyError } from "@/lib/errors";

/**
 * Transaction lifecycle with honest states (see SECURITY.md, "Model"):
 *   idle → signing → pending(hash) → confirmed | reverted | replaced | unknown | error
 * A promise resolving with a hash is NEVER treated as success; only a receipt with status=success is.
 * The pending hash is persisted in localStorage so a reload resumes waiting instead of losing track.
 */
export type TxPhase = "idle" | "signing" | "pending" | "confirmed" | "reverted" | "replaced" | "unknown" | "error";
export type TxState = { phase: TxPhase; hash?: Hash; receipt?: TransactionReceipt; error?: FriendlyError; note?: string };

type Stored = { hash: Hash; chainId: number; savedAt: number };

const storageKey = (key: string) => `cotally:pending:${key}`;
const read = (key: string): Stored | null => {
  try {
    const v = localStorage.getItem(storageKey(key));
    return v ? (JSON.parse(v) as Stored) : null;
  } catch {
    return null;
  }
};
const write = (key: string, v: Stored | null) => {
  try {
    if (v) localStorage.setItem(storageKey(key), JSON.stringify(v));
    else localStorage.removeItem(storageKey(key));
  } catch {
    /* storage unavailable: degrade to in-memory tracking */
  }
};

export function useTxFlow(opts: { key: string; chainId: number; onConfirmed?: (r: TransactionReceipt) => void | Promise<void> }) {
  const { key, chainId } = opts;
  const client = usePublicClient({ chainId: chainId as never }) as PublicClient | undefined;
  const [state, setState] = useState<TxState>({ phase: "idle" });
  const onConfirmed = useRef(opts.onConfirmed);
  useEffect(() => {
    onConfirmed.current = opts.onConfirmed;
  });
  const waiting = useRef<Hash | null>(null);

  const wait = useCallback(
    async (hash: Hash) => {
      if (!client || waiting.current === hash) return;
      waiting.current = hash;
      setState({ phase: "pending", hash });
      try {
        let replacedNote: string | undefined;
        const receipt = await client.waitForTransactionReceipt({
          hash,
          timeout: 180_000,
          pollingInterval: 2_000,
          onReplaced: (r) => {
            replacedNote = r.reason === "repriced" ? "Your wallet re-submitted this transaction with a different fee; tracking the replacement." : `Transaction was ${r.reason}.`;
            write(key, { hash: r.transaction.hash, chainId, savedAt: Date.now() });
            if (r.reason !== "repriced") setState({ phase: "replaced", hash: r.transaction.hash, note: replacedNote });
          },
        });
        write(key, null);
        if (receipt.status === "success") {
          setState({ phase: "confirmed", hash: receipt.transactionHash, receipt, note: replacedNote });
          await onConfirmed.current?.(receipt);
        } else {
          setState({ phase: "reverted", hash: receipt.transactionHash, receipt, error: { kind: "revert", message: "The transaction was mined but reverted. No state changed and nothing was transferred." } });
        }
      } catch (e) {
        // Timeout or RPC failure: the status is unknown, so never claim success or failure.
        const tx = await client.getTransaction({ hash }).catch(() => null);
        if (!tx) {
          write(key, null);
          setState({ phase: "unknown", hash, note: "This transaction is not known to the network (it may have been dropped or replaced). Check the explorer before retrying." });
        } else {
          setState({ phase: "unknown", hash, error: friendlyError(e), note: "Still waiting for a receipt. You can reload safely; tracking will resume." });
        }
      } finally {
        waiting.current = null;
      }
    },
    [client, key, chainId],
  );

  // Resume after reload.
  useEffect(() => {
    const s = read(key);
    if (s && s.chainId === chainId && client) queueMicrotask(() => void wait(s.hash));
  }, [key, chainId, client, wait]);

  const run = useCallback(
    async (send: () => Promise<Hash>) => {
      setState({ phase: "signing" });
      let hash: Hash;
      try {
        hash = await send();
      } catch (e) {
        const err = friendlyError(e);
        setState({ phase: err.kind === "rejected" ? "idle" : "error", error: err });
        return;
      }
      write(key, { hash, chainId, savedAt: Date.now() });
      await wait(hash);
    },
    [key, chainId, wait],
  );

  const reset = useCallback(() => {
    write(key, null);
    setState({ phase: "idle" });
  }, [key]);

  return { state, run, reset, recheck: () => state.hash && wait(state.hash) };
}
