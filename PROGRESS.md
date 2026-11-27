# COTALLY progress

Last updated 27 November 2026. Submission closes 30 November 2026, 23:59 CET.

## What changed on 27 November

Quantity discounts under a uniform clearing price have a trap: each new tier reprices every unit already sold, so one more buyer can leave the merchant with less money. The wizard's own default schedule had this flaw (nine units at 90 earn 810, ten units at 80 earn 800), and so did the worked example on the home page. COTALLY now checks for it before an offer is published.

`packages/shared/src/economics.ts` evaluates every successful quantity from the minimum to the maximum (up to 10,000 points) using bigint token units only. The merchant can enter fixed costs, cost per unit, a profit floor and delivery capacity; these stay in the browser, are not published, and are not enforced by the contract. The engine reports profit cliffs, quantities below the floor, tiers priced at or below unit cost and a maximum above capacity. It then proposes the smallest correction: it raises a tier price only as far as needed (to `ceil(((t−1)·P + v)/t)` for the no-cliff condition and `v + ceil((F + floor)/t)` for the floor), raises the minimum if the deposit price cannot cover costs at the minimum, lowers the maximum to capacity, and drops a tier only when no discount at that threshold can work. It never changes the deposit price and never deepens a discount. Unit tests cover each rule, and a 400-case randomised property test checks that every feasible recommendation is valid for the contract, cliff-free and above the floor at every quantity. A deliberate mutation (removing the cliff rule) makes four tests fail.

The offer wizard's pricing step shows a profit-by-quantity chart with cliffs marked, the plain-language problems, the proposed corrections and an "Apply correction" button. Publishing an uncorrected schedule is still allowed and the page says so. Buyers and merchants now see the committed schedule as a price ladder whose band widths are proportional to unit ranges; on checkout it previews the buyer's own units and how many more are needed for the next price. Headings use a serif display face. The home page headline is now "Together, we buy better", and its worked example uses 81 instead of 80 with an explanation of why.

The contract is unchanged.

CI: GitHub Actions run 45445586073 passed all six jobs on commit c246aef (macOS on the second attempt, after GitHub failed to assign a runner on the first). The release job now does a full checkout, because a shallow clone made its staleness check fail. The release gate now counts a recorded CI run only while no code has changed since the commit it tested.

## Verified on this commit

Commit ac6b5b6, clean working tree, `npm run test:all` on macOS (Intel): build, typecheck and lint passed; 48 contract tests; 55 unit tests (26 in the shared package, including the economics suite); 27 of 27 local lifecycle checks over 20 transactions; the security check including Slither; 13 of 13 Playwright tests, including the cliff detection and correction in the wizard, the price ladder on checkout and the 320/360 px mobile overflow checks. `npm run rehearse:mainnet-fork` passed 27 of 27 checks against real QUSDC at Mainnet fork block 12220345, and re-demonstrated the QUSDC vault-role burn. The read-only Mainnet preflight passed every automatable check; it is BLOCKED only by the missing independent review, and it could not check deployer gas because no deployer address has been supplied. The pricing step and the home page were also inspected in a browser at desktop width and at 360 px (no horizontal overflow). GitHub CI has not yet run on this commit.

## Blockers that need the owner

1. Mainnet deployment. The organisers require a Mainnet contract address. The owner must create and fund a new deployer wallet (about 0.05 QIE), give its public address, and run the deploy command personally with the authorisation phrase. No key is shared with the agent.
2. Public hosting. A live demo URL is required. Deploying the Worker API and Pages site needs a Cloudflare account and API token held by the owner.
3. Independent security review. Requested from `ometere123` by 27 November; the invitation was still unaccepted on 27 November. The Mainnet release gate stays BLOCKED until a review is recorded or the owner records an explicit waiver.
4. Real usage evidence. Settlement and refund on Mainnet need real buyers using their own QUSDC. Nothing may be simulated or presented as customer traction.
5. Disclosure. The rules disqualify "AI-generated projects with minimal developer contribution". The owner should decide how to describe their own contribution truthfully in the submission.

Accepted risk, unchanged: QUSDC's vault role can burn tokens from any address, including COTALLY's escrow (F-04 in `docs/security/FINDINGS.md`). Refunds and rebates are not guaranteed if that happens; checkout says so on Mainnet.

## Next actions

After the owner provides the funded deployer address: run `npm run prepare:mainnet`, have the owner run the authorised deploy, verify the source on the explorer, deploy the API and site, then run one real success scenario and one refund scenario with the owner's own small QUSDC amounts and record the transaction hashes.
