import type { Metadata } from "next";
import { StatusView } from "@/components/status-view";
import { MetricsView } from "@/components/metrics-view";

export const metadata: Metadata = { title: "Status" };

export default function StatusPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Network &amp; indexer status</h1>
        <p className="mt-2 text-muted-foreground">Live checks run from your browser. Blockchain state is authoritative; indexed data is a convenience and may lag.</p>
      </div>
      <StatusView />
      <MetricsView />
    </div>
  );
}
