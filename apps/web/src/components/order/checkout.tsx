"use client";
import { useEffect, useRef, useState } from "react";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { useQueryClient } from "@tanstack/react-query";
import { cotallyOrdersAbi, erc20Abi } from "@cotally/chain";
import { depositFor, formatTokenAmount, nextTier, priceAtUnits, rebateFor } from "@cotally/shared";
import type { PublicClient } from "viem";
import { formatEther } from "viem";
import { useBuyer, readOrderView, type OrderView, type VerifiedDeployment } from "@/hooks/use-chain-reads";
import { useTxFlow } from "@/hooks/use-tx-flow";
import { friendlyError } from "@/lib/errors";
import { tokenSymbol } from "@/lib/config";
import { failureOutcomeText, formatDateTime, unitCount } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input, Label } from "../ui/input";
import { Alert } from "../ui/alert";
import { Amount } from "../amount";
import { TxStatus } from "../tx-status";
import { NetworkGuard, WalletButton } from "../wallet";
import { AddressDisplay } from "../address";

export function Checkout({ o, verified, qtyText, setQtyText }: { o: OrderView; verified: VerifiedDeployment; qtyText: string; setQtyText: (s: string) => void }) {
  const { address, chainId: walletChain } = useAccount();
  const client = usePublicClient({ chainId: o.chainId as never }) as PublicClient | undefined;
  const qc = useQueryClient();
  const buyer = useBuyer(o.chainId, o.orderId, address);
  const { writeContractAsync } = useWriteContract();
  const [ack, setAck] = useState(false);
  const [preflight, setPreflight] = useState<string | null>(null);
  const sym = tokenSymbol(o.chainId);
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["order", o.chainId] });
    await qc.invalidateQueries({ queryKey: ["buyer", o.chainId] });
  };
  const approveTx = useTxFlow({ key: `approve:${o.chainId}:${o.orderId}:${address ?? ""}`, chainId: o.chainId, onConfirmed: refresh });
  const joinTx = useTxFlow({ key: `join:${o.chainId}:${o.orderId}:${address ?? ""}`, chainId: o.chainId, onConfirmed: refresh });

  const remaining = o.maxUnits - o.totalUnits;
  const qty = /^\d{1,5}$/.test(qtyText) ? Number(qtyText) : NaN;
  const capRoom = o.pool.maxTotalLiabilities > o.pool.liabilities ? o.pool.maxTotalLiabilities - o.pool.liabilities : 0n;
  const capUnits = o.baseUnitPrice > 0n ? Number(capRoom / o.baseUnitPrice) : 0;
  const qtyError = !Number.isInteger(qty) || qty < 1 ? "Enter a whole number of units (at least 1)" : qty > remaining ? `Only ${remaining} unit${remaining === 1 ? "" : "s"} remain` : qty > capUnits ? `COTALLY's total deposit limit leaves room for ${capUnits} unit${capUnits === 1 ? "" : "s"} right now` : null;
  const deficit = o.pool.deficit > 0n;
  const deposit = qtyError ? 0n : depositFor(o.baseUnitPrice, qty);
  const priceIfClosedNow = qtyError ? o.currentPrice : priceAtUnits(o.baseUnitPrice, o.tiers, o.totalUnits + qty);
  const potentialRebate = qtyError ? 0n : rebateFor(o.baseUnitPrice, priceIfClosedNow, qty);
  const nt = nextTier(o.tiers, o.totalUnits + (qtyError ? 0 : qty));

  // Keyboard and screen-reader users: the approve button disappears once approval lands, so move focus to the
  // deposit button (once it is enabled) instead of letting it fall back to the top of the page.
  const joinRef = useRef<HTMLButtonElement>(null);
  const focusedAfterApproval = useRef<string | null>(null);
  useEffect(() => {
    const hash = approveTx.state.phase === "confirmed" ? (approveTx.state.hash ?? "confirmed") : null;
    if (hash && !(buyer.data ? buyer.data.allowance < deposit : true) && focusedAfterApproval.current !== hash && joinRef.current && !joinRef.current.disabled) {
      focusedAfterApproval.current = hash;
      joinRef.current.focus();
    }
  });

  if (deficit) {
    return (
      <Alert variant="danger" title="New deposits are paused">
        The contract holds <Amount value={o.pool.balance} symbol={sym} /> but owes <Amount value={o.pool.liabilities} symbol={sym} />. Until that is resolved the contract refuses new deposits. Claims can still be attempted but are paid in the order they arrive while funds last.
      </Alert>
    );
  }

  if (verified.state !== "verified") {
    return (
      <Alert variant="warning" title="Checkout disabled on this network">
        {verified.state === "loading" ? "Verifying contract deployment…" : verified.reason}
      </Alert>
    );
  }

  const b = buyer.data;
  const needsApproval = b ? b.allowance < deposit : true;
  const insufficient = b ? b.tokenBalance < deposit : false;
  const noGas = b ? b.nativeBalance === 0n : false;
  const busy = ["signing", "pending"].includes(approveTx.state.phase) || ["signing", "pending"].includes(joinTx.state.phase);

  async function recheck(): Promise<string | null> {
    if (!client || !address) return "Wallet not connected";
    // Re-read live state immediately before asking for a signature (see SECURITY.md, "Model").
    const fresh = await readOrderView(client, o.chainId, o.contract, o.orderId);
    if (fresh.status !== "OPEN") return "This order is no longer open for funding. The page has been refreshed.";
    if (qty > fresh.maxUnits - fresh.totalUnits) return `Only ${unitCount(fresh.maxUnits - fresh.totalUnits)} remain now.`;
    if (fresh.baseUnitPrice !== o.baseUnitPrice) return "On-chain terms differ from what is displayed. Reload the page.";
    return null;
  }

  async function approve() {
    setPreflight(null);
    const problem = await recheck();
    if (problem) { setPreflight(problem); await refresh(); return; }
    await approveTx.run(() =>
      writeContractAsync({ chainId: o.chainId as never, address: verified.state === "verified" ? verified.token : "0x", abi: erc20Abi, functionName: "approve", args: [o.contract, deposit] }),
    );
  }

  async function join() {
    setPreflight(null);
    const problem = await recheck();
    if (problem) { setPreflight(problem); await refresh(); return; }
    try {
      await client!.simulateContract({ account: address!, address: o.contract, abi: cotallyOrdersAbi, functionName: "joinOrder", args: [o.orderId, qty] });
    } catch (e) {
      setPreflight(friendlyError(e).message);
      return;
    }
    await joinTx.run(() => writeContractAsync({ chainId: o.chainId as never, address: o.contract, abi: cotallyOrdersAbi, functionName: "joinOrder", args: [o.orderId, qty] }));
  }

  return (
    <Card data-testid="checkout">
      <CardHeader>
        <CardTitle>Join this order</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="space-y-1.5">
          <Label htmlFor="qty">Units</Label>
          <Input id="qty" inputMode="numeric" value={qtyText} onChange={(e) => setQtyText(e.target.value.trim())} aria-invalid={Boolean(qtyError)} aria-describedby="qty-help" data-testid="qty-input" />
          <p id="qty-help" className={qtyError ? "text-xs text-danger" : "text-xs text-muted-foreground"} role={qtyError ? "alert" : undefined}>
            {qtyError ?? `${remaining} of ${o.maxUnits} units remaining`}
          </p>
        </div>
        <div className="overflow-hidden rounded-[14px] border border-border">
          <dl className="flex items-end justify-between gap-3 bg-muted/60 px-4 py-4">
            <dt className="t-label pb-1">Your deposit now</dt>
            <dd className="font-display text-[2.25rem] leading-none" data-testid="deposit-amount"><span key={String(deposit)} className="value-in"><Amount value={deposit} symbol={sym} className="[&>span]:ml-1.5 [&>span]:font-sans [&>span]:text-sm" /></span></dd>
          </dl>
          <dl className="divide-y divide-border px-4">
            <div className="flex justify-between gap-3 py-2.5"><dt className="text-muted-foreground">Price if funding closed with your units</dt><dd><span key={String(priceIfClosedNow)} className="value-in"><Amount value={priceIfClosedNow} symbol={sym} /></span></dd></div>
            <div className="flex justify-between gap-3 py-2.5"><dt className="text-muted-foreground">Potential rebate (not guaranteed)</dt><dd data-testid="potential-rebate"><Amount value={potentialRebate} symbol={sym} /></dd></div>
          </dl>
          {nt ? <p className="border-t border-border px-4 py-2.5 t-meta">Next step: <strong className="tabular">{nt.thresholdUnits}</strong> total units → <strong className="tabular">{formatTokenAmount(nt.pricePerUnit)} {sym}</strong> per unit.</p> : null}
        </div>
        <p className="t-meta" data-testid="failure-outcome">
          {failureOutcomeText(o.minUnits, formatDateTime(o.fundingDeadline).local, formatDateTime(o.acceptanceDeadline).local)}
        </p>
        <p className="t-meta">
          Your deposit is {formatTokenAmount(deposit)} {sym}. The discount is provisional until funding closes and the merchant accepts. You may have to return to claim a rebate or refund, which requires QIE gas. Merchant acceptance does not confirm delivery.
        </p>

        {!address ? (
          <div className="space-y-2">
            <p>Connect a wallet to join. Browsing needs no wallet.</p>
            <WalletButton />
          </div>
        ) : (
          <NetworkGuard chainId={o.chainId}>
            <div className="space-y-2 rounded-[12px] border border-border px-3.5 py-3" data-testid="before-you-sign">
            <p className="t-label">Before you sign</p>
            {b ? (
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <dt className="text-muted-foreground">Your {sym} balance</dt><dd className="text-right" data-testid="token-balance"><Amount value={b.tokenBalance} /></dd>
                <dt className="text-muted-foreground">Approved for COTALLY</dt><dd className="text-right" data-testid="allowance"><Amount value={b.allowance} /></dd>
                <dt className="text-muted-foreground">QIE for gas</dt><dd className="text-right tabular">{Number(formatEther(b.nativeBalance)).toFixed(4)}</dd>
              </dl>
            ) : null}
            <div className="space-y-1 text-xs text-muted-foreground">
              <p className="flex flex-wrap items-center gap-1">You will sign for contract <AddressDisplay address={o.contract} chainId={o.chainId} label="COTALLY contract" /> on chain {o.chainId}</p>
              <p className="flex flex-wrap items-center gap-1">Token <AddressDisplay address={verified.token} chainId={o.chainId} label="token" /> ({verified.symbol})</p>
            </div>
            </div>
            {insufficient ? <Alert variant="danger" title="Insufficient token balance">You need <Amount value={deposit} symbol={sym} /> but hold <Amount value={b!.tokenBalance} symbol={sym} />.{o.chainId !== 1990 ? " On Testnet, use the MockQUSDC faucet on the dashboard." : ""}</Alert> : null}
            {noGas ? <Alert variant="warning" title="No QIE for gas">Approvals and deposits need native QIE for fees.{o.chainId === 1983 ? " Get Testnet QIE from https://www.qie.digital/faucet." : ""}</Alert> : null}
            <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-border p-3.5 text-[0.875rem] leading-snug transition-colors hover:border-foreground/30">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--ring)]" checked={ack} onChange={(e) => setAck(e.target.checked)} data-testid="risk-ack" />
              <span>I understand the final price depends on the final funded quantity, the order can fail (then I claim a refund), and on-chain acceptance does not guarantee delivery.</span>
            </label>
            {o.chainId === 1990 ? (
              <Alert variant="warning" title="QUSDC issuer risk">
                Accounts holding QUSDC&apos;s vault role can burn QUSDC from any address, including deposits held by COTALLY. If that happened, your refund or rebate could be unpayable and COTALLY could not prevent it; the contract would stop taking new deposits, and claims would be paid in the order they arrive while funds last. Total deposits across COTALLY are capped at <Amount value={o.pool.maxTotalLiabilities} symbol={sym} />. There has been no independent security audit. Deposit only what you can afford to lose.
              </Alert>
            ) : null}
            {preflight ? <Alert variant="warning" live>{preflight}</Alert> : null}
            <div className="space-y-2" data-testid="join-steps">
              <p className="text-xs text-muted-foreground">Joining takes two wallet confirmations: first allow COTALLY to take exactly your deposit, then deposit it.</p>
              <ol className="grid grid-cols-2 gap-2 text-xs" aria-label="Steps to join">
                <li className={`flex items-center gap-2 rounded-full border px-3 py-1.5 ${needsApproval ? "border-foreground/40 font-medium" : "border-border text-muted-foreground"}`} aria-current={needsApproval ? "step" : undefined}>
                  <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[0.7rem] ${needsApproval ? "bg-primary text-primary-foreground" : "bg-success-bg text-success"}`} aria-hidden>{needsApproval ? "1" : "✓"}</span>
                  <span>{needsApproval ? "Approve" : "Approved"}<span className="sr-only">{needsApproval ? " (current step)" : " (done)"}</span></span>
                </li>
                <li className={`flex items-center gap-2 rounded-full border px-3 py-1.5 ${!needsApproval ? "border-foreground/40 font-medium" : "border-border text-muted-foreground"}`} aria-current={!needsApproval ? "step" : undefined}>
                  <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[0.7rem] ${!needsApproval ? "bg-primary text-primary-foreground" : "bg-muted"}`} aria-hidden>2</span>
                  <span>Deposit<span className="sr-only">{!needsApproval ? " (current step)" : ""}</span></span>
                </li>
              </ol>
            </div>
            {/* Stacked: the side column is too narrow for two pill buttons with their amounts side by side. */}
            <div className="flex flex-col gap-2">
              {needsApproval ? (
                <Button className="flex-1" disabled={Boolean(qtyError) || insufficient || busy || !ack || walletChain !== o.chainId} onClick={approve} data-testid="approve-button">
                  Approve exactly {formatTokenAmount(deposit)} {sym}
                </Button>
              ) : null}
              <Button ref={joinRef} className="flex-1" disabled={Boolean(qtyError) || insufficient || needsApproval || busy || !ack || walletChain !== o.chainId} onClick={join} data-testid="join-button">
                Deposit and join
              </Button>
            </div>
            <TxStatus state={approveTx.state} chainId={o.chainId} successText="Approval confirmed. You can now deposit." onReset={approveTx.reset} onRecheck={approveTx.recheck} />
            <TxStatus state={joinTx.state} chainId={o.chainId} successText="Deposit confirmed on-chain. Your position and what happens next are below, read from the contract." onReset={joinTx.reset} onRecheck={joinTx.recheck} />
          </NetworkGuard>
        )}
      </CardContent>
    </Card>
  );
}
