# macOS Setup and Cross-Platform Development Rules

**For the developer executing Cursor on a Mac.** Compatible with Apple Silicon (`arm64`) and Intel (`x64`) subject to installed tool support; do not assume one CPU architecture.

## 1. Direct answer

The COTALLY project does **not** require Windows. Node.js, npm, Next.js, Hardhat, Solidity, GitHub Actions, Cloudflare Wrangler, viem, wagmi and Playwright can be used on a Mac. The original prompt's Windows-first and PowerShell assumptions are overridden by `13_AGENT_OVERRIDE_MAC.md`.

## 2. Basic Mac prerequisites

- macOS with recent security updates.
- Xcode Command Line Tools for Git/build tooling if needed: `xcode-select --install` (skip if already installed).
- Node.js **22.13.0 or newer**; use the current supported 22.x LTS release for reproducibility. Node can be installed through official installers, an existing version manager or Homebrew **optionally**. Do not force Homebrew.
- npm distributed with Node; `node --version`, `npm --version`, `git --version`.
- Cursor (or another IDE/agent) with repository, terminal and browser access if browser validation is expected.
- QIE-compatible injected wallet in a supported local browser for manual end-to-end checks. Wallet extension support varies by browser; don't promise Apple Safari support without testing it.
- Testnet faucet QIE for external deployment (only when actually needed).

## 3. Suggested first commands

```sh
node --version
npm --version
git --version
npm ci
npm run setup:check
npm run test:contracts
npm run build
npm run test:e2e
```

`npm ci` requires an existing `package-lock.json`; if this is an empty brand-new repository, the agent first creates `package.json` and locks dependencies using `npm install`. These commands are examples of **required scripts to implement**, not claims that a repository already contains them.

## 4. Environment configuration

Use `.env.example` and `apps/api/.dev.vars.example` templates. The agent should create `npm run setup:env` that safely copies templates using Node, **without overwriting existing configuration**. A developer may choose `cp .env.example .env.local` in macOS Terminal, but the build itself must not depend on `cp`, `sed`, `export`, `grep` or any particular shell.

Never commit private keys. For Testnet deploys, keep local-only signer material out of Git, process logging, CI and frontend. No Mainnet secret as a normal environment dependency. Mainnet deployment requires separate deliberate signing/approval.

## 5. Portable package scripts

Use Node 22 APIs and npm workspaces. Good examples:

```json
{
  "scripts": {
    "clean": "node scripts/clean.mjs",
    "setup:check": "node scripts/check-setup.mjs",
    "build:web": "npm run build --workspace=apps/web",
    "typecheck": "node scripts/run-typechecks.mjs"
  }
}
```

Avoid script constructs such as `rm -rf`, `del /Q`, `set FOO=1 &&`, `export FOO=1`, `sed -i`, hardcoded `C:\\...`, `/Users/<name>/...`, or commands that depend on GNU vs BSD implementations. If concurrent processes must run, use a cross-platform Node orchestrator or compatible npm development utility. If the agent chooses `cross-env`, pin it in `devDependencies` and use it only where needed.

## 6. Playwright and browser testing

Playwright browser bundles support macOS; install browsers with the documented command if required. Use headless tests where possible and provide explicit manual wallet-extension acceptance instructions. Browser wallet automation may vary by Chromium, macOS version and extension; do not assert wallet E2E success from a stub provider only.

## 7. Slither and static analysis

Slither involves a Python/Solidity toolchain, which can be more troublesome across OS environments. Run Slither on GitHub Actions Ubuntu as a required CI job. Installing it locally on the Mac is optional. Do **not** block all local frontend development because Python or Slither is unavailable, but keep the security release gate blocked until analysis actually runs.

## 8. Cross-platform CI requirements

Have a matrix running `npm ci`, compilation, lint, typecheck and relevant unit tests on `macos-latest`, `windows-latest`, `ubuntu-latest`. Run Linux-only Slither and headless browser jobs on Ubuntu. Do not claim CI success before actual GitHub jobs run. CI source code must not depend on a developer's shell, local machine architecture or absolute path.

## 9. Troubleshooting order

1. Check Node/npm versions, architecture, lockfile and native package availability.
2. Ensure Hardhat 3 and its plugins match the selected Node version and ESM configuration.
3. Confirm path separator issues and case-sensitive filename differences; Mac default filesystem can be case-insensitive while CI Linux is not.
4. Run local build and tests using npm workspaces.
5. Only after local readiness, troubleshoot wallet extension, QIE RPC or Cloudflare access.
6. Never work around a failing test by changing production contract arithmetic or weakening assertions.

## 10. macOS is not the blocker

Typical genuine blockers are absent cloud auth, empty Testnet faucet balance, unreachable RPC, unsupported explorer verification, real Mainnet gas/token funds, actual third-party users and human authorisation of financial deployment. They are not solved merely by using a Mac and should appear honestly in the release report.
