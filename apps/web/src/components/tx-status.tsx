"use client";
import { Loader2 } from "lucide-react";
import type { TxState } from "@/hooks/use-tx-flow";
import { Alert } from "./ui/alert";
import { TxLink } from "./address";
import { Button } from "./ui/button";

export function TxStatus({ state, chainId, successText, onReset, onRecheck }: { state: TxState; chainId: number; successText: string; onReset?: () => void; onRecheck?: () => void }) {
  const link = state.hash ? <TxLink hash={state.hash} chainId={chainId} /> : null;
  switch (state.phase) {
    case "idle":
      return state.error ? <Alert variant="info" live title="Request cancelled">{state.error.message}</Alert> : null;
    case "signing":
      return (
        <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Confirm in your wallet…
        </div>
      );
    case "pending":
      return (
        <Alert variant="info" live title="Transaction submitted — waiting for a receipt">
          <p>Not final yet. Do not treat this as complete until it is confirmed. You can reload safely.</p>
          {link}
        </Alert>
      );
    case "confirmed":
      return (
        <Alert variant="success" live title="Confirmed on-chain">
          <p>{successText}</p>
          {state.note ? <p>{state.note}</p> : null}
          {link}
        </Alert>
      );
    case "reverted":
      return (
        <Alert variant="danger" live title="Transaction reverted">
          <p>{state.error?.message}</p>
          {link}
          {onReset ? <Button size="sm" variant="outline" onClick={onReset}>Dismiss</Button> : null}
        </Alert>
      );
    case "replaced":
      return (
        <Alert variant="warning" live title="Transaction replaced">
          <p>{state.note}</p>
          {link}
        </Alert>
      );
    case "unknown":
      return (
        <Alert variant="warning" live title="Status unknown">
          <p>{state.note}</p>
          {state.error ? <p>{state.error.message}</p> : null}
          {link}
          <div className="flex gap-2 pt-1">
            {onRecheck ? <Button size="sm" variant="outline" onClick={onRecheck}>Check again</Button> : null}
            {onReset ? <Button size="sm" variant="ghost" onClick={onReset}>Dismiss</Button> : null}
          </div>
        </Alert>
      );
    case "error":
      return (
        <Alert variant="danger" live title={state.error?.kind === "gas" ? "Insufficient gas" : "Could not send transaction"}>
          <p>{state.error?.message}</p>
          {onReset ? <Button size="sm" variant="outline" onClick={onReset}>Dismiss</Button> : null}
        </Alert>
      );
  }
}
