"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useAccount, useConnect, useConnectors, useDisconnect, useSwitchChain, type Connector } from "wagmi";
import { AlertTriangle, LogOut, Wallet } from "lucide-react";
import { NETWORKS, type SupportedChainId } from "@cotally/chain";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTrigger } from "./ui/dialog";
import { Alert } from "./ui/alert";
import { AddressDisplay } from "./address";
import { friendlyError } from "@/lib/errors";
import { deploymentFor, ENABLED_CHAIN_IDS } from "@/lib/config";
import { shortAddress } from "@/lib/utils";

function useReadyConnectors() {
  const connectors = useConnectors();
  const [ready, setReady] = useState<Connector[] | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all(connectors.map(async (c) => ((await c.getProvider().catch(() => null)) ? c : null))).then((list) => {
      if (!alive) return;
      const seen = new Set<string>();
      // Deduplicate: EIP-6963 entries win over the generic injected fallback for the same provider name.
      const sorted = (list.filter(Boolean) as Connector[]).sort((a, b) => Number(b.type === "injected" && b.id !== "injected") - Number(a.type === "injected" && a.id !== "injected"));
      setReady(sorted.filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true))));
    });
    return () => {
      alive = false;
    };
  }, [connectors]);
  return ready;
}

export function WalletButton() {
  // Touch-only devices (phones, tablets) cannot install wallet extensions; they need a wallet app's browser.
  const touch = useSyncExternalStore(
    () => () => {},
    () => window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(pointer: fine)").matches,
    () => false,
  );
  const { address, isConnected, chainId, connector } = useAccount();
  const { connectAsync, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const ready = useReadyConnectors();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isConnected && address) {
    const net = chainId ? NETWORKS[chainId as SupportedChainId] : undefined;
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" data-testid="wallet-connected" aria-label={`Wallet ${shortAddress(address)}${net ? "" : ", wrong network"}: open wallet details`} title={address}>
            <span className={`size-2 rounded-full ${net ? "bg-success" : "bg-warning"}`} aria-hidden />
            <span className="font-mono">{shortAddress(address)}</span>
          </Button>
        </DialogTrigger>
        <DialogContent title="Connected wallet" description={connector?.name}>
          <div className="space-y-3 text-sm">
            <AddressDisplay address={address} chainId={chainId} full label="wallet address" />
            <p>
              Network: <strong>{net?.label ?? `Unsupported chain ${chainId}`}</strong>
            </p>
            <p className="text-muted-foreground">COTALLY never holds your keys. Every payment is a transaction you sign in your wallet.</p>
            <Button variant="outline" className="w-full" onClick={() => { disconnect(); setOpen(false); }}>
              <LogOut /> Disconnect
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid="connect-wallet" aria-label="Connect wallet">
          <Wallet /><span>Connect<span className="hidden min-[400px]:inline lg:hidden xl:inline"> wallet</span></span>
        </Button>
      </DialogTrigger>
      <DialogContent title="Connect a wallet" description="Browser (injected) wallets detected on this device.">
        <div className="space-y-2">
          {ready === null ? <p className="text-sm text-muted-foreground">Detecting wallets…</p> : null}
          {ready?.length === 0 ? (
            <Alert variant="warning" title="No browser wallet detected">
              <span data-testid="no-wallet">
                {touch
                  ? "On a phone, open this page inside a wallet app's built-in browser; COTALLY does not support WalletConnect yet. You can still browse offers and receipts without a wallet."
                  : "Install QIE Wallet or another EVM browser wallet extension, then reload this page. You can still browse offers and receipts without a wallet."}
              </span>
            </Alert>
          ) : null}
          {ready?.map((c) => (
            <Button
              key={c.uid}
              variant="outline"
              className="w-full justify-start"
              disabled={isPending}
              data-testid={`connector-${c.id}`}
              onClick={async () => {
                setError(null);
                try {
                  await connectAsync({ connector: c });
                  setOpen(false);
                } catch (e) {
                  setError(friendlyError(e).message);
                }
              }}
            >
              {c.icon ? <img src={c.icon} alt="" className="size-5 rounded" /> : <Wallet />}
              {c.name}
            </Button>
          ))}
          {error ? <Alert variant="danger" live>{error}</Alert> : null}
          {(ENABLED_CHAIN_IDS as number[]).includes(1983) ? (
            <p className="pt-2 text-xs text-muted-foreground">
              QIE Wallet users: QIE Testnet is hidden until you enable the testnet toggle in the wallet. If switching fails, COTALLY will ask your wallet to add the network.
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Blocks writes when the wallet is on the wrong chain and offers a switch (with add-network fallback). */
export function NetworkGuard({ chainId, children }: { chainId: number; children?: React.ReactNode }) {
  const { isConnected, chainId: walletChain } = useAccount();
  const { switchChainAsync, isPending } = useSwitchChain();
  const [error, setError] = useState<string | null>(null);
  const dep = deploymentFor(chainId);
  if (!isConnected || walletChain === chainId) return <>{children}</>;
  return (
    <Alert variant="warning" live title="Wrong network">
      <p>
        This order lives on <strong>{dep?.label ?? `chain ${chainId}`}</strong> (chain ID {chainId}). Your wallet is on chain {walletChain}. Switch before signing.
      </p>
      <Button
        size="sm"
        className="mt-2"
        disabled={isPending}
        data-testid="switch-network"
        onClick={async () => {
          setError(null);
          try {
            await switchChainAsync({ chainId: chainId as never });
          } catch (e) {
            setError(`${friendlyError(e).message} If you use QIE Wallet, enable its Testnet toggle first.`);
          }
        }}
      >
        <AlertTriangle /> Switch to {dep?.label ?? chainId}
      </Button>
      {error ? <p className="mt-2 text-danger">{error}</p> : null}
    </Alert>
  );
}
