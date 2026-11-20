import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BaseError, ContractFunctionRevertedError, keccak256, toHex, type Address } from "viem";
import { deployFixture, prng, USDC, Status, type Tier } from "../test-utils/helpers.js";
import { OrderModel } from "../test-utils/model.js";

/**
 * Differential, stateful fuzzing (SEC-09, FIN-05, FIN-07, FIN-08, FIN-12).
 * Every random action is applied to both the contract and the independent OrderModel; the model
 * predicts success or the exact custom error, and all invariants F1–F10 are checked after each step.
 *
 * Reproduce a failure: FUZZ_SEED=<seed> FUZZ_RUNS=1 npx hardhat test test/invariants.fuzz.test.ts
 */
const RUNS = Number(process.env.FUZZ_RUNS ?? 12);
const STEPS = Number(process.env.FUZZ_STEPS ?? 70);
const BASE_SEED = Number(process.env.FUZZ_SEED ?? 20261120);

function errorName(e: unknown): string {
  if (e instanceof BaseError) {
    const r = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (r instanceof ContractFunctionRevertedError) return r.data?.errorName ?? "UnknownRevert";
  }
  throw e;
}

function randomTiers(r: ReturnType<typeof prng>, base: bigint, min: number, max: number): Tier[] {
  const n = r.int(1, Math.min(8, max - min + 1));
  const thresholds = new Set<number>();
  while (thresholds.size < n) thresholds.add(r.int(min, max));
  const sorted = [...thresholds].sort((a, b) => a - b);
  let price = base;
  const tiers: Tier[] = [];
  for (const t of sorted) {
    const maxDrop = price - 1n;
    if (maxDrop <= 0n) break;
    const drop = 1n + BigInt(Math.floor(r.next() * Number(maxDrop < 50n * USDC ? maxDrop : 50n * USDC)));
    price = price - (drop > maxDrop ? maxDrop : drop);
    tiers.push({ thresholdUnits: t, pricePerUnit: price });
  }
  return tiers;
}

describe(`CotallyOrders — differential invariant fuzzing (${RUNS} runs x ${STEPS} steps)`, () => {
  for (let run = 0; run < RUNS; run++) {
    const seed = BASE_SEED + run;
    it(`seed ${seed}`, async () => {
      const r = prng(seed);
      const f = await deployFixture();
      const model = new OrderModel();
      const actors = [...f.buyers, f.outsider];
      const merchants = [f.merchant, f.buyers[4]]; // a buyer can also be a merchant on another order
      const payoutOf = new Map<number, Address>();
      const participants = [...new Map(actors.concat(merchants).map((w) => [w.account.address, w])).values()];
      const log: string[] = [];
      // the merchant may also act as a buyer on any order (including, adversarially, their own)
      await f.token.write.mint([f.merchant.account.address, 1_000_000n * USDC]);
      await f.token.write.approve([f.orders.address, 2n ** 255n], { account: f.merchant.account });

      const checkAll = async () => {
        const now = await f.now();
        let sumOutstanding = 0n;
        for (let id = 1; id <= model.orders.length; id++) {
          const m = model.orders[id - 1];
          const c = await f.order(BigInt(id));
          assert.equal(await f.status(BigInt(id)), model.status(m, now), `status order ${id}`);
          assert.equal(c.totalUnits, m.totalUnits);
          assert.equal(c.totalDeposits, m.totalDeposits);
          // F2
          assert.equal(c.totalDeposits, BigInt(c.totalUnits) * c.baseUnitPrice);
          assert.equal(c.totalWithdrawn, m.withdrawn);
          assert.equal(c.clearingPrice, m.clearing);
          let sumUnits = 0;
          let sumRebates = 0n;
          let sumRefundable = 0n;
          let sumDeposits = 0n;
          for (const a of participants) {
            const addr = a.account.address;
            const p = await f.orders.read.getBuyerPosition([BigInt(id), addr]);
            const mp = m.positions.get(addr);
            assert.equal(p.units, mp?.units ?? 0);
            assert.equal(p.deposited, mp?.deposited ?? 0n);
            const [reb, ref] = await f.orders.read.getClaimableAmount([BigInt(id), addr]);
            assert.equal(reb, model.rebateOf(m, addr), `rebate ${id} ${addr}`);
            assert.equal(ref, model.refundOf(m, addr, now), `refund ${id} ${addr}`);
            // F6: never both claimable
            assert.ok(reb === 0n || ref === 0n);
            if (mp) {
              sumUnits += mp.units;
              sumDeposits += mp.deposited;
              if (m.accepted) sumRebates += mp.deposited - BigInt(mp.units) * m.clearing;
              sumRefundable += mp.deposited;
            }
          }
          // F1
          assert.equal(sumUnits, c.totalUnits);
          assert.equal(sumDeposits, c.totalDeposits);
          if (m.accepted) {
            // F3: deposits = merchant entitlement + Σ rebate entitlements
            assert.equal(c.merchantEntitlement, model.merchantEntitlement(m));
            assert.equal(c.totalDeposits, c.merchantEntitlement + sumRebates);
          }
          const s = model.status(m, now);
          if (s === Status.FAILED_MINIMUM || s === Status.FAILED_ACCEPTANCE) {
            // F4
            assert.equal(c.totalDeposits, sumRefundable);
            assert.equal(c.merchantEntitlement, 0n);
          }
          // F5: deposits = withdrawn + outstanding
          sumOutstanding += c.totalDeposits - c.totalWithdrawn;
        }
        const liabilities = await f.orders.read.totalLiabilities();
        assert.equal(liabilities, model.liabilities);
        assert.equal(liabilities, sumOutstanding);
        // F8: balance covers liabilities
        assert.ok((await f.bal(f.orders.address)) >= liabilities);
      };

      const exec = async (label: string, predicted: ReturnType<OrderModel["join"]>, tx: () => Promise<unknown>, balAddr?: Address) => {
        log.push(label);
        const before = balAddr ? await f.bal(balAddr) : 0n;
        try {
          await tx();
          if (!predicted.ok) assert.fail(`[seed ${seed}] ${label}: contract succeeded, model expected ${predicted.error}\n${log.join("\n")}`);
          if (predicted.paid && balAddr) assert.equal((await f.bal(balAddr)) - before, predicted.paid.amount, `${label} paid amount`);
        } catch (e) {
          if (e instanceof assert.AssertionError) throw e;
          const name = errorName(e);
          if (predicted.ok) assert.fail(`[seed ${seed}] ${label}: contract reverted ${name}, model expected success\n${log.join("\n")}`);
          assert.equal(name, predicted.error, `[seed ${seed}] ${label}`);
        }
      };

      for (let step = 0; step < STEPS; step++) {
        const roll = r.next();
        const now = await f.now();
        const nextTs = now + 1n;
        await f.networkHelpers.time.setNextBlockTimestamp(nextTs);

        if (model.orders.length === 0 || roll < 0.1) {
          const min = r.int(1, 8);
          const max = r.int(min, min + r.int(0, 12));
          const base = BigInt(r.int(1, 200)) * USDC + BigInt(r.int(0, 999_999));
          const tiers = randomTiers(r, base, min, max);
          const fd = nextTs + BigInt(r.int(60, 3600));
          const ad = fd + BigInt(r.int(60, 3600));
          const merchant = r.pick(merchants);
          const payout = r.pick([f.payout, f.outsider]).account.address;
          const params = { payoutRecipient: payout, offerHash: keccak256(toHex(`o${step}`)), baseUnitPrice: base, minUnits: min, maxUnits: max, fundingDeadline: fd, acceptanceDeadline: ad };
          log.push(`create min=${min} max=${max} base=${base} tiers=${tiers.length}`);
          await f.orders.write.createOrder([params, tiers], { account: merchant.account });
          const id = model.create({ merchant: merchant.account.address, base, min, max, fundingDeadline: fd, acceptanceDeadline: ad, tiers });
          payoutOf.set(id, payout);
          await checkAll();
          continue;
        }
        const id = r.int(1, model.orders.length);
        const m = model.orders[id - 1];
        const who = r.pick(actors.concat(merchants));
        const addr = who.account.address;
        const big = BigInt(id);

        if (roll < 0.45) {
          const units = r.bool(0.08) ? 0 : r.int(1, Math.max(1, m.max - m.totalUnits + (r.bool(0.15) ? 2 : 0)));
          await exec(`join #${id} ${addr.slice(0, 6)} x${units}`, model.join(id, addr, units, nextTs), () => f.orders.write.joinOrder([big, units], { account: who.account }));
        } else if (roll < 0.55) {
          const acc = r.bool(0.8) ? merchants.find((x) => x.account.address === m.merchant)! : who;
          await exec(`accept #${id}`, model.accept(id, acc.account.address, nextTs), () => f.orders.write.acceptOrder([big], { account: acc.account }));
        } else if (roll < 0.62) {
          await exec(`claimMerchant #${id}`, model.claimMerchant(id, nextTs), () => f.orders.write.claimMerchantProceeds([big], { account: who.account }), payoutOf.get(id));
        } else if (roll < 0.74) {
          await exec(`rebate #${id} ${addr.slice(0, 6)}`, model.claimRebate(id, addr, nextTs), () => f.orders.write.claimRebate([big], { account: who.account }), addr);
        } else if (roll < 0.86) {
          await exec(`refund #${id} ${addr.slice(0, 6)}`, model.claimRefund(id, addr, nextTs), () => f.orders.write.claimRefund([big], { account: who.account }), addr);
        } else if (roll < 0.89) {
          const c = r.bool(0.8) ? merchants.find((x) => x.account.address === m.merchant)! : who;
          await exec(`cancel #${id}`, model.cancel(id, c.account.address, nextTs), () => f.orders.write.cancelOrder([big], { account: c.account }));
        } else {
          // advance time, frequently landing exactly on a deadline boundary
          const target = r.pick([m.fundingDeadline - 1n, m.fundingDeadline, m.acceptanceDeadline - 1n, m.acceptanceDeadline, nextTs + BigInt(r.int(1, 2000))]);
          if (target > nextTs) {
            log.push(`time -> ${target}`);
            await f.networkHelpers.time.increaseTo(target);
          } else {
            await f.networkHelpers.mine();
          }
        }
        await checkAll();
      }

      // Drain: settle everything that can be settled and prove the contract ends with zero liabilities
      const end = Math.max(...model.orders.map((o) => Number(o.acceptanceDeadline))) + 1;
      // accept any awaiting orders first (just before their deadline if still possible)
      for (let id = 1; id <= model.orders.length; id++) {
        const m = model.orders[id - 1];
        const now = (await f.now()) + 1n;
        if (model.status(m, now) === Status.AWAITING_ACCEPTANCE && r.bool(0.5)) {
          const merchant = merchants.find((x) => x.account.address === m.merchant)!;
          await f.networkHelpers.time.setNextBlockTimestamp(now);
          await exec(`drain-accept #${id}`, model.accept(id, m.merchant, now), () => f.orders.write.acceptOrder([BigInt(id)], { account: merchant.account }));
        }
      }
      const current = Number(await f.now());
      if (end > current) await f.networkHelpers.time.increaseTo(end);
      const now = (await f.now()) + 1n;
      for (let id = 1; id <= model.orders.length; id++) {
        const m = model.orders[id - 1];
        if (m.accepted && !m.merchantClaimed) {
          await f.networkHelpers.time.setNextBlockTimestamp((await f.now()) + 1n);
          await exec(`drain-merchant #${id}`, model.claimMerchant(id, now), () => f.orders.write.claimMerchantProceeds([BigInt(id)], { account: f.outsider.account }), payoutOf.get(id));
        }
        for (const a of participants) {
          const addr = a.account.address;
          const t = (await f.now()) + 1n;
          await f.networkHelpers.time.setNextBlockTimestamp(t);
          if (model.rebateOf(m, addr) > 0n) {
            await exec(`drain-rebate #${id}`, model.claimRebate(id, addr, t), () => f.orders.write.claimRebate([BigInt(id)], { account: a.account }), addr);
          } else if (model.refundOf(m, addr, t) > 0n) {
            await exec(`drain-refund #${id}`, model.claimRefund(id, addr, t), () => f.orders.write.claimRefund([BigInt(id)], { account: a.account }), addr);
          }
        }
      }
      await checkAll();
      assert.equal(await f.orders.read.totalLiabilities(), 0n, `[seed ${seed}] liabilities remain after drain`);
      assert.equal(await f.bal(f.orders.address), 0n);
    });
  }
});
