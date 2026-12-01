"use client";
import { buyerNextSteps, formatDateTime, unitCount } from "@/lib/utils";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { useQueryClient } from "@tanstack/react-query";
import { cotallyOrdersAbi } from "@cotally/chain";
import type { PublicClient } from "viem";
import { useBuyer, type OrderView, type VerifiedDeployment } from "@/hooks/use-chain-reads";
import { useTxFlow } from "@/hooks/use-tx-flow";
import { friendlyError } from "@/lib/errors";
import { tokenSymbol } from "@/lib/config";
import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Alert } from "../ui/alert";
import { Amount } from "../amount";
import { TxStatus } from "../tx-status";
import { NetworkGuard } from "../wallet";

type Fn = "claimRebate" | "claimRefund" | "acceptOrder" | "claimMerchantProceeds" | "cancelOrder";

function useAction(o: OrderView, fn: Fn) {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: o.chainId as never }) as PublicClient | undefined;
  const qc = useQueryClient();
  const { writeContractAsync } = useWriteContract();
  const [pre, setPre] = useState<string | null>(null);
  const tx = useTxFlow({
    key: `${fn}:${o.chainId}:${o.orderId}:${address ?? ""}`,
    chainId: o.chainId,
    onConfirmed: async () => {
      await qc.invalidateQueries({ queryKey: ["order", o.chainId] });
      await qc.invalidateQueries({ queryKey: ["buyer", o.chainId] });
    },
  });
  const run = async () => {
    setPre(null);
    try {
      // Simulation surfaces the contract's own revert reason before the wallet prompt.
      await client!.simulateContract({ account: address!, address: o.contract, abi: cotallyOrdersAbi, functionName: fn, args: [o.orderId] });
    } catch (e) {
      setPre(friendlyError(e).message);
      await qc.invalidateQueries({ queryKey: ["order", o.chainId] });
      return;
    }
    await tx.run(() => writeContractAsync({ chainId: o.chainId as never, address: o.contract, abi: cotallyOrdersAbi, functionName: fn, args: [o.orderId] }));
  };
  return { tx, run, pre };
}

export function BuyerPosition({ o, verified }: { o: OrderView; verified: VerifiedDeployment }) {
  const { address } = useAccount();
  const buyer = useBuyer(o.chainId, o.orderId, address);
  const rebate = useAction(o, "claimRebate");
  const refund = useAction(o, "claimRefund");
  const sym = tokenSymbol(o.chainId);
  // The claim button disappears once its claim lands: move keyboard focus to the confirmation, not the page top.
  const resultRef = useRef<HTMLDivElement>(null);
  const focusedFor = useRef<string | null>(null);
  useEffect(() => {
    const done = [rebate.tx.state, refund.tx.state].find((st) => st.phase === "confirmed");
    const key = done ? (done.hash ?? "confirmed") : null;
    if (key && focusedFor.current !== key && resultRef.current) {
      focusedFor.current = key;
      resultRef.current.focus();
    }
  });
  if (!address) return null;
  const b = buyer.data;
  if (!b) return null;
  if (b.units === 0) return null;
  const busy = (p: string) => p === "signing" || p === "pending";
  const finalCost = o.accepted ? o.clearingPrice * BigInt(b.units) : null;
  return (
    <Card data-testid="buyer-position">
      <CardHeader>
        <CardTitle>Your position (read from the contract)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <dl className="grid grid-cols-2 gap-2">
          <dt className="text-muted-foreground">Units</dt><dd className="text-right tabular" data-testid="position-units">{b.units}</dd>
          <dt className="text-muted-foreground">Deposited</dt><dd className="text-right"><Amount value={b.deposited} symbol={sym} /></dd>
          {finalCost != null ? (<><dt className="text-muted-foreground">Final cost</dt><dd className="text-right"><Amount value={finalCost} symbol={sym} /></dd></>) : null}
          <dt className="text-muted-foreground">Claimable rebate</dt><dd className="text-right" data-testid="claimable-rebate"><Amount value={b.claimableRebate} symbol={sym} /></dd>
          <dt className="text-muted-foreground">Claimable refund</dt><dd className="text-right" data-testid="claimable-refund"><Amount value={b.claimableRefund} symbol={sym} /></dd>
        </dl>
        {((steps) => steps ? (
          <div className="rounded-[12px] border border-border bg-muted/50 px-4 py-3" data-testid="next-steps">
            <p className="t-label">What happens next</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[0.875rem] leading-snug">{steps.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
        ) : null)(buyerNextSteps(o.status, o.minUnits, formatDateTime(o.fundingDeadline).local, formatDateTime(o.acceptanceDeadline).local))}
        {b.rebateClaimed ? <Alert variant="success">Rebate claimed.</Alert> : null}
        {b.refundClaimed ? <Alert variant="success">Full refund claimed.</Alert> : null}
        {o.accepted && !b.rebateClaimed && b.claimableRebate === 0n ? <p className="text-xs text-muted-foreground">No discount tier was reached, so there is no rebate. You paid the base price.</p> : null}
        {verified.state === "verified" && (b.claimableRebate > 0n || b.claimableRefund > 0n) ? (
          <NetworkGuard chainId={o.chainId}>
            {b.claimableRebate > 0n ? (
              <Button className="w-full" onClick={rebate.run} disabled={busy(rebate.tx.state.phase)} data-testid="claim-rebate">
                Claim rebate of <Amount value={b.claimableRebate} symbol={sym} />
              </Button>
            ) : null}
            {b.claimableRefund > 0n ? (
              <Button className="w-full" onClick={refund.run} disabled={busy(refund.tx.state.phase)} data-testid="claim-refund">
                Claim full refund of <Amount value={b.claimableRefund} symbol={sym} />
              </Button>
            ) : null}
          </NetworkGuard>
        ) : null}
        {rebate.pre ? <Alert variant="warning" live>{rebate.pre}</Alert> : null}
        {refund.pre ? <Alert variant="warning" live>{refund.pre}</Alert> : null}
        <div ref={resultRef} tabIndex={-1} className="space-y-3 outline-none" data-testid="claim-result">
          <TxStatus state={rebate.tx.state} chainId={o.chainId} successText="Rebate transferred to your wallet." onReset={rebate.tx.reset} onRecheck={rebate.tx.recheck} />
          <TxStatus state={refund.tx.state} chainId={o.chainId} successText="Refund transferred to your wallet." onReset={refund.tx.reset} onRecheck={refund.tx.recheck} />
        </div>
      </CardContent>
    </Card>
  );
}

export function MerchantPanel({ o, verified }: { o: OrderView; verified: VerifiedDeployment }) {
  const { address } = useAccount();
  const accept = useAction(o, "acceptOrder");
  const claim = useAction(o, "claimMerchantProceeds");
  const cancel = useAction(o, "cancelOrder");
  const sym = tokenSymbol(o.chainId);
  const isMerchant = address?.toLowerCase() === o.merchant.toLowerCase();
  const canClaim = o.accepted && !o.merchantClaimed;
  if (!isMerchant && !canClaim) return null;
  const busy = (p: string) => p === "signing" || p === "pending";
  const entitlementPreview = o.priceIsFinal ? o.merchantEntitlement : o.currentPrice * BigInt(o.totalUnits);
  return (
    <Card data-testid="merchant-panel">
      <CardHeader>
        <CardTitle>{isMerchant ? "Merchant controls" : "Merchant proceeds"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {verified.state !== "verified" ? <Alert variant="warning">Actions disabled: {verified.state === "loading" ? "verifying" : verified.reason}</Alert> : (
          <NetworkGuard chainId={o.chainId}>
            {isMerchant && o.status === "AWAITING_ACCEPTANCE" ? (
              <div className="space-y-2">
                <p>Funding closed with {unitCount(o.totalUnits)}. Accepting fixes the clearing price at <Amount value={o.currentPrice} symbol={sym} /> and your entitlement at <Amount value={entitlementPreview} symbol={sym} />. It does not transfer funds; withdraw separately.</p>
                <Button className="w-full" onClick={accept.run} disabled={busy(accept.tx.state.phase)} data-testid="accept-order">Accept order</Button>
              </div>
            ) : null}
            {isMerchant && o.status === "OPEN" && o.totalUnits === 0 ? (
              <div className="space-y-2">
                <p className="text-muted-foreground">No buyer has joined. You may cancel now; once anyone contributes, cancellation is impossible.</p>
                <Button variant="outline" className="w-full" onClick={cancel.run} disabled={busy(cancel.tx.state.phase)} data-testid="cancel-order">Cancel offer</Button>
              </div>
            ) : null}
            {isMerchant && o.status === "OPEN" && o.totalUnits > 0 ? <p className="text-muted-foreground">Funding is open. You can accept once funding closes (deadline or sell-out) if at least {o.minUnits} units are funded.</p> : null}
            {canClaim ? (
              <div className="space-y-2">
                <p>Proceeds of <Amount value={o.merchantEntitlement} symbol={sym} /> will be sent to the fixed payout address. Anyone may trigger this; funds can only go to that address.</p>
                <Button className="w-full" onClick={claim.run} disabled={busy(claim.tx.state.phase)} data-testid="claim-proceeds">Withdraw proceeds</Button>
              </div>
            ) : null}
            {o.accepted && o.merchantClaimed ? <Alert variant="success">Proceeds of <Amount value={o.merchantEntitlement} symbol={sym} /> were withdrawn.</Alert> : null}
            {isMerchant && (o.status === "FAILED_ACCEPTANCE" || o.status === "FAILED_MINIMUM") ? <Alert variant="info">This order failed. Buyers can claim full refunds; there are no merchant proceeds.</Alert> : null}
          </NetworkGuard>
        )}
        {[accept, claim, cancel].map((a, i) => (a.pre ? <Alert key={i} variant="warning" live>{a.pre}</Alert> : null))}
        <TxStatus state={accept.tx.state} chainId={o.chainId} successText="Order accepted on-chain. The clearing price is now final." onReset={accept.tx.reset} onRecheck={accept.tx.recheck} />
        <TxStatus state={claim.tx.state} chainId={o.chainId} successText="Proceeds transferred to the payout address." onReset={claim.tx.reset} onRecheck={claim.tx.recheck} />
        <TxStatus state={cancel.tx.state} chainId={o.chainId} successText="Offer cancelled." onReset={cancel.tx.reset} onRecheck={cancel.tx.recheck} />
      </CardContent>
    </Card>
  );
}
