import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="space-y-12 sm:space-y-16">
      <PageHeader label="Dashboard · Read from the contract" title={<>Your <em>dashboard</em></>} lead="Orders you joined and offers you created, with anything you can claim. Positions are read directly from the contract; no account or sign-in is needed." />
      <Dashboard />
    </div>
  );
}
