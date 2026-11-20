# 90-day plan

Every number here is a **proposed target, not a result**. Achieved results are 0 merchants, 0 orders and 0 buyers as of 20 Nov 2026.

| Days | Focus | Target (proposed) | Measured by |
|---|---|---|---|
| 0–15 | Testnet proof and real-wallet QA | Testnet lifecycle evidence PASS; QIE Wallet manual checklist complete; 5 merchant discovery interviews | `evidence/testnet/*`, `docs/traction/merchant-interviews.md` |
| 15–30 | Security | Independent review engaged; all High/Medium resolved; Mainnet canary with own funds | `docs/security/FINDINGS.md`, `evidence/mainnet/canary.json` |
| 30–60 | Merchant pilots | 2–3 independent crypto-native merchants run a real offer (workshop seats or licences) | On-chain `OrderCreated` from non-team wallets |
| 30–60 | Buyers | 8–15 independent buyer wallets across the pilots | Distinct `OrderJoined` buyers excluding `excluded-wallets.md` |
| 60–90 | Repeat usage | At least 1 merchant publishes a second offer; fulfilment feedback collected from both sides | Repeat merchant wallet; feedback records |
| 60–90 | Conversion | Measure link opens → wallet connects → deposits (privacy-preserving, aggregate only) | Funnel counts without personal data |
| 90 | Revenue experiment | Interview-based test of a transparent merchant fee or SaaS integration. No contract change without review. | Merchant willingness-to-pay notes |
| Ongoing | Commercial and regulatory | Consumer-law and payments review in pilot jurisdictions before a broad launch | Legal memo (external) |
