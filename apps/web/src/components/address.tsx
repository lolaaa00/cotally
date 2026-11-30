"use client";
import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { explorerAddress, explorerTx } from "@/lib/config";
import { shortAddress, cn } from "@/lib/utils";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  );
}

export function AddressDisplay({ address, chainId, full = false, label = "address", className }: { address: string; chainId?: number; full?: boolean; label?: string; className?: string }) {
  const url = chainId ? explorerAddress(chainId, address) : null;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-0.5 font-mono text-xs", className)}>
      <span className={full ? "min-w-0" : "truncate"} title={address}>
        {full ? (
          // Two unbreakable halves: if the address must wrap, it splits evenly instead of orphaning a character.
          <>
            <span className="inline-block">{address.slice(0, Math.ceil(address.length / 2))}</span>
            <span className="inline-block">{address.slice(Math.ceil(address.length / 2))}</span>
          </>
        ) : shortAddress(address)}
      </span>
      <CopyButton value={address} label={label} />
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`View ${label} on explorer`}>
          <ExternalLink className="size-3.5" />
        </a>
      ) : null}
    </span>
  );
}

export function TxLink({ hash, chainId, label = "View transaction" }: { hash: string; chainId: number; label?: string }) {
  const url = explorerTx(chainId, hash);
  if (!url) return <span className="font-mono text-xs break-all">{hash}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline">
      {label} <span className="font-mono">{shortAddress(hash, 6)}</span> <ExternalLink className="size-3" />
    </a>
  );
}
