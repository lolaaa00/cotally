# Contributing

Thanks for your interest in COTALLY. Bug reports, documentation fixes and focused pull requests are welcome.

## Setup

Node 22.13 or later (`.nvmrc` pins 22.23.1), npm and git. No accounts or keys are needed.

```bash
npm ci
npm run build
npm run dev          # local chain, contracts, Worker + D1 and the web app at http://localhost:3000
```

Use `npm ci` with the committed lockfile. To change dependencies, use `npx npm@11 install` (npm 10.9 crashes on this workspace's peer graph).

## Before opening a pull request

```bash
npm run test:all
```

This builds everything and runs typecheck, lint, contract tests, unit tests, the local lifecycle, the security checks and the browser tests. CI runs the same on Ubuntu, Windows and macOS. Please add or update tests with behaviour changes, and do not weaken a test to make it pass.

## Ground rules

- **The deployed contract is immutable.** Changes to `packages/contracts/contracts` affect only a future deployment, need new tests, and invalidate the recorded review until it is renewed.
- **Money is bigint.** Token amounts are integers in base units; never use JavaScript numbers for them.
- **The chain is the authority.** The API and indexer are conveniences; financial state and claims must keep working from direct chain reads.
- **No secrets in the repo.** Keys and tokens go only in the git-ignored `.env`; `.env.example` holds names, never values.
- **Honest claims.** Documentation and UI must not claim delivery, audits, adoption or results that have not happened.

## Security issues

Please do not open public issues for vulnerabilities. See [SECURITY.md](SECURITY.md).
