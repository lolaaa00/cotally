# COTALLY | Highest-priority amendment to the mega prompt

**Read and obey before executing the original mega prompt.** This file resolves platform and specification differences. It must be included alongside the mega prompt when starting Cursor or another agent.

## Replacement instruction (copyable to the top of the original prompt if preferred)

> The executing developer uses **macOS** (Apple Silicon or Intel). Treat macOS as a **first-class primary development environment**; continue to support Windows and Ubuntu. Disregard all older directives that assume Windows 11 is the current operating system, PowerShell is mandatory, or that Windows-only setup is required. Use Node.js >=22.13.0, npm workspaces and cross-platform Node/TypeScript-based build, test, release and deployment scripts. Do not require WSL, Linux VMs, Docker, Homebrew, Bash-only tooling or commercial subscriptions. Optional OS-specific setup notes may be provided. Run available tests on the actual host; validate macOS, Windows and Ubuntu in GitHub Actions where compatible. Slither may run on Ubuntu CI without being installed on the Mac. Keep Next.js static export on Cloudflare Pages Free and Hono/Workers/D1 on free plans. Maintain **Testnet 1983 → security gate → explicitly authorised Mainnet 1990** release sequence. The financial contract must remain deterministic, non-upgradeable and without administrator custody. Implement the complete application, tests and documented continuation scripts. Do not invent deployments or claim that credentials alone resolve gas/funding, human approvals, third-party audits or real merchant traction.

## Actual instruction differences

| Earlier instruction | Binding replacement |
|---|---|
| `Windows 11 as primary development platform` | **macOS primary executing OS**; Windows/Ubuntu supported |
| `PowerShell-compatible` as the sole requirement | npm scripts implemented in cross-platform Node.js/TypeScript; PowerShell, zsh and Bash are optional shells |
| `Windows and Ubuntu CI` only | Add **macOS CI** matrix where practical; maintain Windows and Ubuntu; Slither runs Ubuntu |
| Any hardcoded Windows drive paths | Use `node:path`, `fileURLToPath`, project-root discovery and portable relative paths |
| `rm -rf`, `cp`, `export KEY=...`, `sed -i`, or platform-specific command in npm scripts | Replace with Node scripts or genuinely cross-platform npm packages, with no assumption of POSIX/GNU utilities |
| Machine-local wallet key in `.env` | Local-only Testnet secret or interactive signer; secrets excluded from logs, Git and frontend; Mainnet use explicit locally authorised signing |
| One-shot means production instantly live | One-shot means **complete implementation and local checks**; actual Testnet and Mainnet evidence still requires real authorised network actions |

## Acceptance clarifications superseding ambiguity

- **Offer status:** `OPEN` until the funding deadline or the order reaches maximum units. Only then can the merchant accept, provided minimum units were funded and the acceptance deadline has not passed.
- **Expiry:** If minimum units were not reached at funding close, all deposits become refundable immediately. If minimum units were reached but the merchant fails to accept before the acceptance deadline, all deposits become refundable. The merchant cannot take proceeds from either failure case.
- **Completion:** Merchant acceptance on-chain finalises the *financial order*; it is not evidence of delivery. UI states and receipt labels must make this distinction.
- **Timing:** The contract must enforce `acceptanceDeadline > fundingDeadline`; optional early close occurs only at maximum capacity. Use block timestamps, strict boundary tests and bounded input validation.
- **Pricing:** Buyers deposit `baseUnitPrice × quantity`. Clearing price derives from total units after funding closes. No floating-point token arithmetic. All buyer rebates are pull claims.
- **Cancellation:** The merchant can cancel only if no buyer contribution has been accepted. Do not introduce arbitrary post-funding cancellation rights.
- **Accounting:** The only accepted outgoing transfer paths are merchant proceeds, buyer rebate and buyer full refund as defined in `03_CONTRACT_SPEC.md`.
- **Metadata:** Wallet-signed off-chain metadata is an unauthoritative display layer. The contract's immutable offer hash, price tiers and amounts remain authoritative.
- **Indexing:** No database or indexer state is allowed to gate, override or fabricate claims; direct contract reads are the fallback.
- **Testnet token:** Testnet MockQUSDC is not evidence that real bridged Mainnet QUSDC will behave identically.

## Work-completion rules

Do not ask to choose between npm/pnpm, Next.js/Vite, Cloudflare/Vercel, or Mainnet/Testnet: those decisions are locked. Investigate genuine incompatibilities, document deviations, and prefer free-tier-compliant solutions. If network credentials, faucet funds, deployer authorisation or a Mainnet canary are unavailable, finish the software and provide exact blocked gates and commands. Do not automatically submit or spend funds.

The pack is a technical specification, not a security certification or an assertion of already deployed infrastructure.
