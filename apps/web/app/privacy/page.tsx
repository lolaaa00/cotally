import type { Metadata } from "next";
import { Prose } from "@/components/prose";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <Prose>
      <h1>Privacy and data handling</h1>
      <h2>Public by design</h2>
      <p>Blockchain transactions are public and permanent. Your wallet address, the orders you join, the units you buy and the amounts you claim are visible to anyone. Wallet addresses are pseudonymous, not private.</p>
      <h2>What the COTALLY API stores</h2>
      <ul>
        <li>Offer descriptions submitted by merchants (content-addressed by hash) and the submitting wallet address.</li>
        <li>An index of public contract events (order IDs, addresses, amounts, transaction hashes).</li>
        <li>Optional merchant profiles that merchants sign and publish themselves.</li>
        <li>Short-lived single-use sign-in nonces, stored as hashes.</li>
        <li>Optional feedback you choose to send, including any contact detail you type.</li>
        <li>Rate-limit counters keyed by a salted hash of your IP address and the route; raw IP addresses are not stored.</li>
      </ul>
      <h2>What we never collect</h2>
      <p>Private keys, seed phrases, delivery addresses, identity documents, payment card data. COTALLY never asks for them. Do not put personal information in offer descriptions. They are public and permanent.</p>
      <h2>Browser storage</h2>
      <p>The site stores your selected network and references to your own pending transaction hashes in your browser&apos;s local storage so it can resume tracking after a reload.</p>
      <h2>Third parties</h2>
      <p>Your browser talks directly to QIE RPC endpoints and your wallet extension. Hosting is provided by Cloudflare. No analytics or advertising trackers are used.</p>
      <p>A merchant may add an image link to their offer. When you view that offer, your browser loads the image from the merchant&apos;s chosen web host, which can see your IP address and browser details, as with any image on the web. COTALLY sends no referrer with that request, so the host is not told which page you were viewing. COTALLY does not control those hosts. Offers without a merchant image use COTALLY&apos;s own artwork.</p>
    </Prose>
  );
}
