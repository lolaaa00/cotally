"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Menu, X } from "lucide-react";
import { DEPLOYMENT_BY_CHAIN, ENABLED_CHAIN_IDS } from "@/lib/config";
import { useNetworkStore } from "@/lib/store";
import { WalletButton } from "./wallet";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/explore", label: "Explore" },
  { href: "/create", label: "Create offer" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/help", label: "How it works" },
];

export function NetworkSelect() {
  const { viewChainId, setViewChainId } = useNetworkStore();
  // Persisted store values exist only in the browser; render a neutral placeholder during static prerender.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const dep = DEPLOYMENT_BY_CHAIN[viewChainId as keyof typeof DEPLOYMENT_BY_CHAIN];
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="sr-only">Network</span>
      <span className={cn("rounded px-1.5 py-0.5 font-semibold uppercase tracking-wide", dep?.isProductionValue ? "bg-danger-bg text-danger" : "bg-warning-bg text-warning")} aria-hidden>
        {mounted ? (dep?.isProductionValue ? "Mainnet" : dep?.chainId === 31337 ? "Local" : "Testnet") : "…"}
      </span>
      <select
        aria-label="Network"
        className="h-8 rounded-md border border-input bg-card px-2 text-xs"
        value={mounted ? viewChainId : ""}
        onChange={(e) => setViewChainId(Number(e.target.value))}
        data-testid="network-select"
      >
        {!mounted ? <option value="">Loading</option> : null}
        {ENABLED_CHAIN_IDS.map((id) => (
          <option key={id} value={id}>
            {DEPLOYMENT_BY_CHAIN[id]!.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  // Menu state is keyed to the route, so navigating closes it without an effect.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const setOpen = (v: boolean) => setOpenPath(v ? pathname : null);
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:gap-4">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight" aria-label="COTALLY home">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-xs font-bold text-primary-foreground" aria-hidden>
            Co
          </span>
          COTALLY
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn("rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground", pathname === n.href && "bg-muted text-foreground")} aria-current={pathname === n.href ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden sm:block">
            <NetworkSelect />
          </div>
          <WalletButton />
          <button className="rounded-md p-2 hover:bg-muted md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open ? (
        <nav className="border-t px-4 py-3 md:hidden" aria-label="Mobile">
          <div className="mb-3 sm:hidden">
            <NetworkSelect />
          </div>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="block rounded-md px-2 py-2 text-sm hover:bg-muted">
              {n.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm text-muted-foreground sm:grid-cols-[2fr_1fr_1fr]">
        <div className="space-y-2">
          <p className="font-semibold text-foreground">COTALLY</p>
          <p>Merchant-committed group purchasing with deterministic on-chain settlement on QIE. Non-custodial: funds are held by an immutable contract, never by COTALLY.</p>
          <p className="text-xs">On-chain acceptance is a financial event only. It does not prove that any product or service was delivered.</p>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Product">
          <Link href="/explore">Explore offers</Link>
          <Link href="/create">Create an offer</Link>
          <Link href="/status">Network status</Link>
        </nav>
        <nav className="flex flex-col gap-1" aria-label="Legal">
          <Link href="/help">How it works</Link>
          <Link href="/terms">Terms &amp; limitations</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </div>
    </footer>
  );
}
