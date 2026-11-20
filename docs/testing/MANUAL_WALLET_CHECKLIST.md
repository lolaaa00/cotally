# Manual real-wallet acceptance checklist (QIE Wallet + one other EVM wallet)

Automated E2E uses an injected test provider. These checks must be done by a person with real browser extensions. Record the result, date, browser, wallet version and the transaction hashes in `evidence/testnet/manual-wallet.json`.

| # | Step | Expected |
|---|---|---|
| 1 | Open the site with QIE Wallet installed. Click Connect. | "QIE Wallet" appears (EIP-6963 `me.qiewallet`), listed separately from any other wallet |
| 2 | Reject the connection | "You cancelled the request" message; nothing is connected |
| 3 | Connect while the wallet is on Mainnet, then open a Testnet order | "Wrong network" banner and a switch button |
| 4 | Switch with the wallet's Testnet toggle **off** | Switch fails (4902). The app requests `wallet_addEthereumChain`, or shows the toggle guidance |
| 5 | Enable the Testnet toggle and switch | Banner clears |
| 6 | Dashboard → Mint test mQUSDC | Receipt confirmed; balance updates |
| 7 | Approve the exact amount, then reject the join in the wallet | Approval confirmed; join shows "Request cancelled"; no position |
| 8 | Join again | "Deposit confirmed on-chain"; position re-read from the contract |
| 9 | Reload during a pending transaction | Tracking resumes from localStorage; no false success |
| 10 | Switch account in the wallet | Position/balance refresh for the new account |
| 11 | Disconnect the site from the wallet (empty `accountsChanged`) | The app shows disconnected |
| 12 | Merchant create flow, including the metadata signature | Order ID taken from the receipt; share link works on another device |
| 13 | Claim rebate / refund on accepted / failed orders | Exact amounts; claimed state shown |
| 14 | Repeat 1, 8 and 13 with a second wallet (e.g. MetaMask, Rabby) | Same behaviour |
| 15 | Mobile browser wallet (if available) at 360 px | Usable; no horizontal scroll |
