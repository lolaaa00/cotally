# Cursor / Coding-Agent Handoff Message

**This is the short task message to paste alongside the original COTALLY mega prompt and this specification pack.** It is not an additional product feature.

> You have been given the original COTALLY mega one-shot prompt and the accompanying `COTALLY_SPEC_PACK` Markdown files. Before coding, read `13_AGENT_OVERRIDE_MAC.md`, `00_START_HERE.md`, and all numbered documents through `14_VERIFIED_REFERENCES.md`. Follow the precedence rules in `00_START_HERE.md`; when the original prompt says Windows-first or PowerShell-based, use the newer **macOS-first, cross-platform npm** requirements. Do not request architectural choices already frozen by this pack.
>
> This is an implementation task. Inspect the repository, then produce a traceability checklist and execute contract-first through local tests, full Next.js frontend, Hono/Cloudflare D1 backend, indexed blockchain receipts, browser testing, Cloudflare configuration, Testnet deployment tooling, security checks and QIE hackathon reviewer materials. Use **npm workspaces, Next.js static export, Solidity/Hardhat 3, QIE Testnet 1983 first, QIE Mainnet 1990 only with explicit financial authorisation**, and stay compatible with hobby/free infrastructure.
>
> Do not stop at scaffolding or a written plan. Autonomously implement and repair everything possible in the available environment. Make real commands, check exit codes, inspect receipts, verify post-state and produce evidence. Do not fabricate chain transactions, source verification, independent audit, CI results, production URLs, traction or human approval. Do not spend Mainnet funds, deploy financial contracts to Mainnet, enable public real-fund custody or submit the hackathon entry without explicit approval.
>
> If external access is missing, finish all independent work and record precise blockers, required variables or faucet funding, and executable continuation commands. At completion, give real test results, source commit, deployment states, uncompleted security checks and one truthful release gate status. You are expected to demonstrate substantial developer-level engineering reasoning and human-reviewable decisions, not just generated code.

## Local folder use

For Cursor on a Mac, the recommended approach is to **extract the specification pack into the repository** under `specs/cotally/`, open the repository folder, and include the original mega prompt plus the handoff message above in Agent mode. This avoids relying on the chat attachment limit. If the folder name differs, give the agent the actual path. Do not copy example private keys into the repository.

The agent should version-control the specification pack as input requirements, unless the repository already has another documented conventions-based location. There is no requirement to upload the files to GitHub before coding.

## Recommended first checks

- Verify `node --version`, `npm --version`, OS architecture and Git repository status.
- Locate or initialise npm workspaces; ensure no unwanted pnpm/yarn lockfiles are introduced.
- Build a requirement-to-test traceability file linking `01_PRD.md` through `12_ACCEPTANCE_RELEASE_GATES.md` to implemented code and tests.
- Start with `CotallyOrders.sol` and local financial invariants; do not start by polishing landing pages.
- Keep `evidence/` factual and distinguish missing credentials from missing code.
