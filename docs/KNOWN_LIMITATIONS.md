# Known limitations

## Product

- There is no delivery oracle, dispute process or arbitration. Acceptance is a payment event only.
- One payment token per deployment: QUSDC on Mainnet. There is no native-QIE checkout.
- A merchant can cancel only before the first deposit. No partial fulfilment, instalments or subscriptions.
- A merchant cannot decline an order once funding has closed. Buyers get their refund only after the acceptance deadline passes (up to 7 days after funding closes). A `decline` needs a new contract version.
- After a rebate or refund is claimed, its button disappears and keyboard focus is not moved to the confirmation message (the confirmation is announced through a live region).
- Wallets: injected browser wallets only (QIE Wallet, MetaMask and others through EIP-6963). There is no WalletConnect, so on a phone the site must be opened inside a wallet's own browser.
- The pricing check runs in the merchant's browser and is advisory. The contract settles whatever terms are signed.
- Merchant names and profiles are self-described and unverified. QIE ID is not integrated yet.

## Money and token

- **QUSDC issuer burn (F-04).** A QUSDC `VAULT_ROLE` holder can burn tokens held by COTALLY. Refunds and rebates are entitlements that can be paid only while the contract holds the tokens; after a burn, claims are paid first come, first served until the balance runs out, and new deposits are refused.
- **Exposure caps.** Each order's potential deposits are capped at 50 QUSDC and all outstanding liabilities at 200 QUSDC. The caps are immutable; raising them needs a new deployment.
- **Shared capacity (F-12).** When outstanding deposits reach 200 QUSDC, new deposits wait until earlier orders settle. Claims are never blocked by the cap.
- **Unclaimed entitlements hold capacity (F-14).** Buyer rebates and refunds can only be claimed by the buyer and never expire, so unclaimed ones keep counting toward the 200 QUSDC cap. If enough is left unclaimed, new deposits stop until it is claimed. No funds are lost; every entitlement stays claimable.
- A zero rebate (no tier reached) is not claimable; `claimRebate` reverts `NothingToClaim`.
- Tokens sent directly to the contract stay locked; there is no sweep, by design.

## Infrastructure and evidence

- Public QIE Testnet was waived by the owner on 23 November 2026 (faucet offline); a local Mainnet-fork rehearsal replaced it. No Testnet evidence exists.
- Real QIE Wallet behaviour has not been checked manually yet ([checklist](testing/MANUAL_WALLET_CHECKLIST.md)); automated tests use an injected test wallet.
- QIE's `eth_fillTransaction` mis-estimates gas. The release scripts estimate with `eth_estimateGas` and replay each call at its exact gas limit before sending; browser wallets do their own estimation.
- When the indexer is unavailable, the dashboard's direct-chain fallback scans at most 25 × 9,000 recent blocks; older orders remain reachable by link.
- Indexer metrics sum amounts in SQLite 64-bit integers, so they are display-only for very large values.
- An order whose description was never stored logs a `404` for `/api/v1/metadata/<hash>` in the browser console; the page shows "Description unavailable" correctly. Kept because answering `200` would make the currently deployed frontend show the wrong notice.
- Any wallet can store a hash-consistent description through the API even if no order ever uses it (bounded by a 20 KB body limit and 10 requests a minute per IP).

## Security and adoption

- No professional security audit; a limited, AI-assisted external review ([record](security/EXTERNAL_REVIEW.md)).
- No external merchants or customers yet; the only Mainnet activity is the team-operated canary ([traction](TRACTION.md)).
