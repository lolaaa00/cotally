# 90-day plan

Every number here is a **proposed target, not a result**. Achieved as of 29 Nov 2026: contract live and source-verified on QIE Mainnet, hosted at https://cotally.pages.dev, team-operated canary passed; 0 external merchants, 0 external orders, 0 external buyers.

| Days | Focus | Target (proposed) | Measured by |
|---|---|---|---|
| 0–15 | Real-wallet QA and first offer | QIE Wallet manual checklist complete on Mainnet; owner approves public checkout; one team-run digital offer (workshop or resource bundle) shared publicly; 5 merchant discovery interviews | `docs/testing/MANUAL_WALLET_CHECKLIST.md`, `docs/decisions/public-checkout.json`, `docs/traction/merchant-interviews.md` |
| 15–30 | Security | Professional security review engaged (the current review is limited and AI-assisted); open Medium items reassessed; cap review before any increase | `docs/security/FINDINGS.md`, `docs/decisions/independent-review.json` |
| 30–60 | Merchant pilots | 2–3 independent crypto-native merchants run a real offer (workshop seats or licences) | On-chain `OrderCreated` from non-team wallets |
| 30–60 | Buyers | 8–15 independent buyer wallets across the pilots | Distinct `OrderJoined` buyers excluding `excluded-wallets.md` |
| 60–90 | Repeat usage | At least 1 merchant publishes a second offer; fulfilment feedback collected from both sides | Repeat merchant wallet; feedback records |
| 60–90 | Conversion | Measure link opens → wallet connects → deposits (privacy-preserving, aggregate only) | Funnel counts without personal data |
| 90 | Revenue experiment | Interview-based test of a transparent merchant fee or SaaS integration. No contract change without review. | Merchant willingness-to-pay notes |
| Ongoing | Commercial and regulatory | Consumer-law and payments review in pilot jurisdictions before a broad launch | Legal memo (external) |
