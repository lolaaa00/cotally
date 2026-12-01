"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { DEFAULT_CHAIN_ID, DEPLOYMENT_BY_CHAIN, ENABLED_CHAIN_IDS, explorerAddress } from "@/lib/config";
import { useNetworkStore } from "@/lib/store";
import { WalletButton } from "./wallet";
import { BrandMark } from "./brand/brand-mark";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/explore", label: "Explore" },
  { href: "/create", label: "Create offer" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/help", label: "How it works" },
];

export function NetworkSelect() {
  const { viewChainId, setViewChainId } = useNetworkStore();
  // Persisted store values exist only in the browser. The static prerender shows the build's default network
  // (the only one in production), so the header keeps its width when the page hydrates.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const shownChainId = mounted ? viewChainId : DEFAULT_CHAIN_ID;
  const dep = DEPLOYMENT_BY_CHAIN[shownChainId as keyof typeof DEPLOYMENT_BY_CHAIN];
  return (
    <label className="relative flex h-10 items-center gap-2 rounded-full border border-foreground/15 bg-card/60 pl-3 pr-1 text-[0.82rem] transition-colors hover:border-foreground/35">
      <span className="sr-only">Network</span>
      <span className="flex items-center gap-1.5 font-mono text-[0.7rem] uppercase tracking-[0.12em]" aria-hidden>
        <span className={cn("size-1.5 rounded-full", dep?.isProductionValue ? "bg-[#ff8a6b] shadow-[0_0_0_3px_rgb(255_138_107/0.22)]" : "bg-[#d8a63a] shadow-[0_0_0_3px_rgb(216_166_58/0.22)]")} />
        {dep?.isProductionValue ? "Mainnet" : dep?.chainId === 31337 ? "Local" : "Testnet"}
      </span>
      <select
        aria-label="Network"
        className="h-8 cursor-pointer appearance-none rounded-full bg-transparent pl-1 pr-3 text-[0.82rem] font-medium focus-visible:outline-2 focus-visible:outline-ring"
        value={shownChainId}
        onChange={(e) => setViewChainId(Number(e.target.value))}
        disabled={!mounted}
        data-testid="network-select"
      >
        {ENABLED_CHAIN_IDS.map((id) => (
          <option key={id} value={id}>
            {DEPLOYMENT_BY_CHAIN[id]!.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function NavLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={cn("group relative whitespace-nowrap px-2.5 py-2 text-[0.95rem] transition-colors xl:px-3", active ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
      {label}
      {/* Underline draws on the "travel" curve; stays drawn for the current page. */}
      <span aria-hidden className={cn("absolute inset-x-2.5 bottom-1 h-px xl:inset-x-3 origin-left bg-foreground transition-transform duration-500 ease-[cubic-bezier(0.65,0,0.35,1)]", active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100")} />
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  // Menu state is keyed to the route, so navigating closes it without an effect.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const setOpen = (v: boolean) => setOpenPath(v ? pathname : null);
  return (
    <header className="sticky top-0 z-40 border-b border-foreground/10 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-[72px] w-full max-w-[1240px] items-center gap-2 px-4 sm:gap-6 sm:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2 text-[1rem] font-semibold sm:gap-2.5 sm:text-[1.05rem] tracking-[0.04em]" aria-label="COTALLY home">
          <BrandMark className="size-7 text-foreground sm:size-8" />
          COTALLY
        </Link>
        <nav className="hidden items-center lg:flex" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.href} href={n.href} label={n.label} active={pathname === n.href} />
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
          <div className="hidden sm:block">
            <NetworkSelect />
          </div>
          <WalletButton />
          <button className="grid size-10 place-items-center rounded-full border border-foreground/15 transition-colors hover:border-foreground/40 lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open ? (
        <nav className="border-t border-foreground/10 bg-background px-5 pb-8 pt-4 lg:hidden" aria-label="Mobile">
          <div className="mb-5 sm:hidden">
            <NetworkSelect />
          </div>
          {NAV.map((n, i) => (
            <Link key={n.href} href={n.href} className="rise block border-b border-foreground/10 py-3.5 font-display text-[2rem] leading-none" style={{ animationDelay: `${i * 60}ms` }} aria-current={pathname === n.href ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}

export function SiteFooter() {
  const mainnet = DEPLOYMENT_BY_CHAIN[1990 as keyof typeof DEPLOYMENT_BY_CHAIN];
  const contractUrl = mainnet?.ordersAddress ? explorerAddress(1990, mainnet.ordersAddress) : null;
  return (
    <footer className="tone-night mt-24 border-t border-foreground/10">
      <div className="mx-auto w-full max-w-[1240px] px-5 pb-10 pt-16 sm:px-8 sm:pt-20">
        <p className="font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.95] tracking-[-0.02em]">
          More together. <em className="text-[var(--citrus)]">Less</em> per person.
        </p>
        <div className="mt-14 grid gap-10 border-t border-[var(--line)] pt-10 text-[0.95rem] sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1.2fr]">
          <div className="space-y-3 text-[var(--fg-muted)]">
            <p className="flex items-center gap-2.5 font-semibold tracking-[0.04em] text-[var(--fg)]"><BrandMark className="size-7 text-[var(--lilac)]" />COTALLY</p>
            <p className="max-w-sm leading-relaxed">Merchant-committed group purchasing with deterministic on-chain settlement on QIE. Non-custodial: funds are held by an immutable contract, never by COTALLY.</p>
          </div>
          <nav className="flex flex-col gap-2.5" aria-label="Product">
            <span className="t-label mb-1">Product</span>
            <Link className="w-fit hover:text-[var(--citrus)]" href="/explore">Explore offers</Link>
            <Link className="w-fit hover:text-[var(--citrus)]" href="/create">Create an offer</Link>
            <Link className="w-fit hover:text-[var(--citrus)]" href="/status">Network status</Link>
          </nav>
          <nav className="flex flex-col gap-2.5" aria-label="Legal">
            <span className="t-label mb-1">Learn</span>
            <Link className="w-fit hover:text-[var(--citrus)]" href="/help">How it works</Link>
            <Link className="w-fit hover:text-[var(--citrus)]" href="/terms">Terms &amp; limitations</Link>
            <Link className="w-fit hover:text-[var(--citrus)]" href="/privacy">Privacy</Link>
          </nav>
          <div className="space-y-2.5">
            <span className="t-label block">Settlement</span>
            {contractUrl ? (
              <a className="group inline-flex w-fit items-center gap-1.5 hover:text-[var(--citrus)]" href={contractUrl} target="_blank" rel="noopener noreferrer">
                Verified contract on QIE <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </a>
            ) : null}
            <p className="text-[var(--fg-muted)]">Paid in QUSDC · Chain 1990</p>
          </div>
        </div>
        <p className="mt-12 border-t border-[var(--line)] pt-6 text-[0.85rem] leading-relaxed text-[var(--fg-muted)]">
          On-chain acceptance is a financial event only. It does not prove that any product or service was delivered.
        </p>
      </div>
    </footer>
  );
}
