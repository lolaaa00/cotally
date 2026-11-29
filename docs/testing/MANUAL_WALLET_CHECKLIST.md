# Manual wallet check (QIE Wallet on QIE Mainnet)

The automated browser tests use an injected test wallet against a local chain. They prove the app's logic, not compatibility with the real QIE Wallet extension. This check is done by a person with the real extension on https://cotally.pages.dev. Steps 1–7 send no transactions and cost nothing.

**Status: NOT YET PERFORMED.** Record the date, browser, QIE Wallet version and the result of each step in `evidence/mainnet/manual-wallet.json` when done.

| # | Step | Expected |
|---|---|---|
| 1 | Open the site with QIE Wallet installed; click Connect | "QIE Wallet" is listed (EIP-6963 `me.qiewallet`) |
| 2 | Reject the connection request in the wallet | "You cancelled the request"; nothing connected |
| 3 | Connect while the wallet is on another network | "Wrong network" banner with a switch button |
| 4 | Click switch | Wallet asks to switch (or add) QIE Mainnet 1990; banner clears |
| 5 | Open `/dashboard` with a wallet that took part in an order (for example a canary buyer wallet imported for this check) | Its positions and claimed amounts are shown, read from the contract |
| 6 | Switch account in the wallet | Dashboard refreshes for the new account |
| 7 | Disconnect the site in the wallet | The app shows disconnected |
| 8 | Optional, spends a little QUSDC: join an open order with 1 unit, rejecting the first signature, then approving | "Request cancelled", then "Deposit confirmed"; exact approval; position shown |
| 9 | Repeat steps 1, 4 and 5 with a second wallet (MetaMask or Rabby) | Same behaviour |
| 10 | Repeat steps 1–4 in a mobile wallet browser at about 360 px wide | Usable, no sideways scrolling |
