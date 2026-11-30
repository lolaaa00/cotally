import type { Metadata } from "next";
import { Prose } from "@/components/prose";

export const metadata: Metadata = { title: "Terms & limitations" };

export default function TermsPage() {
  return (
    <Prose>
      <h1>Terms &amp; service limitations</h1>
      <p><strong>Status:</strong> COTALLY is early-stage software built for QIE Hackathon 3.0. It has automated tests and static analysis but has <strong>not</strong> had an independent professional security audit.</p>
      <h2>What the software does</h2>
      <ul>
        <li>Holds buyer deposits in an immutable, non-upgradeable contract with no owner and no administrative withdrawal.</li>
        <li>Computes one clearing price from the published tiers and the final funded quantity.</li>
        <li>Lets the merchant&apos;s fixed payout address receive exactly the accepted amount, and lets each buyer withdraw their own rebate or refund.</li>
        <li>Limits its own exposure on QIE Mainnet: at most 50 QUSDC of potential deposits per order and at most 200 QUSDC owed across all orders, fixed in the contract. It refuses new deposits whenever it holds less than it owes.</li>
      </ul>
      <h2>What it does not do</h2>
      <ul>
        <li>It does not verify merchant identity. Merchant profiles are self-described and unverified.</li>
        <li>It does not guarantee delivery, quality or fulfilment. Merchant acceptance is not evidence of delivery.</li>
        <li>It does not arbitrate disputes or reverse confirmed transactions.</li>
        <li>It does not guarantee room for new deposits. All orders share the 200 QUSDC cap, and unclaimed rebates and refunds keep counting toward it until they are claimed.</li>
        <li>It cannot protect against loss caused by the payment token itself (for example, a depeg or bridge failure). QUSDC&apos;s code also lets accounts holding its vault role burn tokens from any address, including deposits held by COTALLY. If that happened, refunds and payouts could fail and COTALLY could not prevent it.</li>
      </ul>
      <h2>Merchant responsibilities</h2>
      <p>Merchants are solely responsible for the accuracy of their offer description, for delivering what they sell, and for complying with consumer, tax and payment laws in their jurisdictions.</p>
      <h2>Buyer responsibilities</h2>
      <p>Buyers are responsible for securing their wallets, verifying the contract and token addresses shown before signing, and claiming rebates or refunds (which requires native QIE gas).</p>
      <h2>Networks</h2>
      <p>QIE Testnet uses MockQUSDC, a test token with no value. Test activity is never presented as real commerce. Mainnet checkout is enabled only after deployment verification and a real-value canary.</p>
      <h2>No fees, no advice</h2>
      <p>Version 1 charges no protocol fee. Nothing on this site is financial, legal or investment advice.</p>
    </Prose>
  );
}
