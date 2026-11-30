"use client";
import { MAINNET_QUSDC_ADDRESS } from "@cotally/chain";
import { DEPLOYMENT_BY_CHAIN, ENABLED_CHAIN_IDS } from "@/lib/config";
import { AddressDisplay } from "./address";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";

export function NetworkFacts() {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Networks and tokens in this build</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {ENABLED_CHAIN_IDS.map((id) => {
          const d = DEPLOYMENT_BY_CHAIN[id]!;
          return (
            <div key={id} className="space-y-1.5 border-t pt-3 first:border-0 first:pt-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {d.label} <span className="text-xs text-muted-foreground">chain {id}</span>
                {d.financialActionsEnabled ? <Badge variant="success">Contract configured</Badge> : <Badge variant="muted">Financial actions disabled</Badge>}
              </p>
              <p className="flex flex-wrap items-center gap-1 text-muted-foreground">COTALLY contract: {d.ordersAddress ? <AddressDisplay address={d.ordersAddress} chainId={id} /> : "not deployed"}</p>
              <p className="flex flex-wrap items-center gap-1 text-muted-foreground">
                Payment token: {d.tokenAddress ? <AddressDisplay address={d.tokenAddress} chainId={id} /> : "not deployed"}
                {id === 1990 ? " (official QUSDC)" : " (MockQUSDC, a test token with no value)"}
              </p>
              {d.disabledReason ? <p className="text-xs text-muted-foreground">{d.disabledReason}</p> : null}
            </div>
          );
        })}
        <p className="text-xs text-muted-foreground">Official QUSDC on QIE Mainnet: <span className="break-all font-mono">{MAINNET_QUSDC_ADDRESS}</span></p>
      </CardContent>
    </Card>
  );
}
