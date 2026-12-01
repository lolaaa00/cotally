import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/prose";

export const metadata: Metadata = { title: "How it works" };

export default function HelpPage() {
  return (
    <Prose>
      <h1>How COTALLY works</h1>
      <p>COTALLY is a single, immutable smart contract on QIE that enforces a merchant&apos;s published quantity-discount offer. This page explains exactly what happens to your money.</p>
      <h2>1. The offer</h2>
      <p>A merchant sets a maximum (base) unit price, minimum and maximum units, up to eight discount tiers, a funding deadline and a later acceptance deadline, plus a fixed payout address. The contract stores these terms and a hash of the product description. Nobody can change them afterwards, including COTALLY and the merchant.</p>
      <h2>2. Your deposit</h2>
      <ul>
        <li>You deposit <strong>base price × units</strong>. This is the most you can ever pay.</li>
        <li>You first approve the exact token amount, then join. Two wallet transactions, both requiring native QIE for gas.</li>
        <li>The discount you see while funding is open is <strong>provisional</strong>. It can only improve as more units fund; it is fixed when the merchant accepts.</li>
        <li>You may join more than once. The order closes immediately when it sells out.</li>
      </ul>
      <h2>3. When funding closes</h2>
      <ul>
        <li><strong>Minimum reached:</strong> the merchant has until the acceptance deadline to accept. Acceptance fixes one clearing price for everyone.</li>
        <li><strong>Minimum not reached:</strong> every buyer can claim a full refund.</li>
        <li><strong>Merchant misses the acceptance deadline:</strong> every buyer can claim a full refund, and the merchant can withdraw nothing.</li>
      </ul>
      <p>A sold-out order can be accepted before its original funding deadline. Otherwise the merchant cannot close funding early to pick a worse tier.</p>
      <h2>4. Settlement is pull-based</h2>
      <p>Nothing is sent automatically. After acceptance the merchant (or anyone) triggers a payout of exactly <em>units × clearing price</em> to the fixed payout address, and each buyer claims their own rebate of <em>units × (base − clearing)</em>. Refunds are claimed the same way. Unclaimed entitlements stay claimable indefinitely; there is no admin sweep.</p>
      <h2>5. Limits on what COTALLY holds</h2>
      <ul>
        <li>On QIE Mainnet, an order&apos;s potential deposits (deposit price × maximum units) can be at most <strong>50 QUSDC</strong>, and everything COTALLY owes across all orders can be at most <strong>200 QUSDC</strong>. These caps are fixed in the contract.</li>
        <li>All orders share the 200 QUSDC capacity. When it is full, new deposits wait until earlier orders settle and their money is claimed. Checkout tells you how many units still fit.</li>
        <li>Unclaimed rebates and refunds count toward the cap until they are claimed, so claiming promptly frees room for everyone.</li>
        <li>If the contract ever holds less than it owes, it refuses new deposits. Claims are never blocked by the caps.</li>
      </ul>
      <p>Live figures are on the <Link href="/status">status page</Link>.</p>
      <h2>6. If COTALLY&apos;s servers are down</h2>
      <p>The website reads your position and sends claims directly to the contract through your wallet. The COTALLY API only stores product descriptions and a search index; it cannot move, block or redirect funds.</p>
      <h2>7. What acceptance does <em>not</em> mean</h2>
      <p>Acceptance is a financial event. It does not prove that the product or service was delivered. Fulfilment is the merchant&apos;s off-chain responsibility, and v1 has no dispute process.</p>
      <h2>8. Verify it yourself</h2>
      <p>Every order has a public receipt page showing the contract address, offer hash, totals, clearing price and transaction links. Open any order from <Link href="/explore">Explore</Link> and choose Receipt. See also <Link href="/terms">terms &amp; limitations</Link> and <Link href="/status">network status</Link>.</p>
    </Prose>
  );
}
