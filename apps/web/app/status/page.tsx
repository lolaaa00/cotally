import type { Metadata } from "next";
import { StatusView } from "@/components/status-view";
import { MetricsView } from "@/components/metrics-view";
import { PageHeader } from "@/components/page-header";
import { NetworkFacts } from "@/components/network-facts";

export const metadata: Metadata = { title: "Status" };

export default function StatusPage() {
  return (
    <div className="space-y-12 sm:space-y-16">
      <PageHeader label="Status · Live checks" title={<>Network &amp; indexer <em>status</em></>} lead="Live checks run from your browser. Blockchain state is authoritative; indexed data is a convenience and may lag." />
      <StatusView />
      <NetworkFacts />
      <MetricsView />
    </div>
  );
}
