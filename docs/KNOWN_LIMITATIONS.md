# Known limitations

**Product scope**

- There is no delivery oracle, dispute process or arbitration. Acceptance is a financial event only.
- Each deployment accepts a single token: QUSDC on Mainnet, MockQUSDC on Testnet. There is no native-QIE checkout.
- A merchant can cancel only before the first contribution. No partial fulfilment, instalments or subscriptions.

**Token**

- A QUSDC `VAULT_ROLE` holder can burn tokens held by COTALLY, which would make deposits unrecoverable (F-04).

**Contract behaviour**

- A zero rebate (no tier reached) is not claimable. `claimRebate` reverts `NothingToClaim`.
- Tokens sent directly to the contract are permanently locked, because there is no sweep by design.

**Infrastructure and evidence**

- The QIE Testnet RPC (`rpc1testnet.qie.digital`) refused connections from the build machine for most of 20 Nov 2026. The faucet was offline, so Testnet was waived by the owner on 23 Nov 2026 and replaced with a local Mainnet-fork rehearsal. No Testnet evidence exists.
- Wallet support was proven with an injected EIP-6963 test provider against a local EVM. Real QIE Wallet behaviour is **not yet manually verified** (see `docs/testing/MANUAL_WALLET_CHECKLIST.md`).
- The dashboard's direct-chain fallback scans at most 25 × 9,000 recent blocks when the indexer is unavailable. Older orders remain reachable by link.
- Indexer metrics sum amounts in SQLite 64-bit integers, so they are display-only for very large values.
- Remote GitHub Actions has not run (the repository has not been pushed from this environment).

**Security and adoption**

- There has been no independent security audit, and no real merchants or customers yet. Traction is zero, and the product says so.

- **Global deposit cap (F-10).** All open orders share one 200 QUSDC cap on outstanding deposits. When it is full, new deposits wait until existing orders settle and their claims are withdrawn. Claims are never blocked by the cap. Checkout says how many units currently fit.
