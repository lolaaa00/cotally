import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { deployFixture, USDC, Status } from "../test-utils/helpers.js";

describe("CotallyOrders — funding, acceptance, settlement", () => {
  it("CT-005 one buyer joining multiple times accumulates exactly (FIN-03)", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    const b = f.buyers[0];
    const before = await f.bal(b.account.address);
    await f.join(id, b, 2);
    await f.join(id, b, 3);
    const pos = await f.orders.read.getBuyerPosition([id, b.account.address]);
    assert.equal(pos.units, 5);
    assert.equal(pos.deposited, 500n * USDC);
    assert.equal(before - (await f.bal(b.account.address)), 500n * USDC);
    assert.equal(await f.bal(f.orders.address), 500n * USDC);
    const o = await f.order(id);
    assert.equal(o.totalUnits, 5);
    assert.equal(o.totalDeposits, 500n * USDC);
    assert.equal(await f.orders.read.totalLiabilities(), 500n * USDC);
  });

  it("CT-027 OrderJoined event matches state", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    await f.join(id, f.buyers[0], 2);
    await f.viem.assertions.emitWithArgs(
      f.join(id, f.buyers[0], 3),
      f.orders,
      "OrderJoined",
      [id, f.buyers[0].account.address, 3, 300n * USDC, 5, 5],
    );
  });

  it("rejects zero units and over-capacity joins (CT-008, FIN-04)", async () => {
    const f = await deployFixture();
    const id = await f.createOrder({ maxUnits: 6, minUnits: 3 }, [{ thresholdUnits: 5, pricePerUnit: 90n * USDC }]);
    await f.viem.assertions.revertWithCustomError(f.join(id, f.buyers[0], 0), f.orders, "InvalidUnits");
    await f.join(id, f.buyers[0], 4);
    await f.viem.assertions.revertWithCustomErrorWithArgs(f.join(id, f.buyers[1], 3), f.orders, "ExceedsCapacity", [3, 2]);
    await f.join(id, f.buyers[1], 2); // final units fill exactly
    assert.equal(await f.status(id), Status.AWAITING_ACCEPTANCE); // CT-007 sold out closes immediately
    await f.viem.assertions.revertWithCustomErrorWithArgs(
      f.join(id, f.buyers[2], 1),
      f.orders,
      "InvalidStatus",
      [id, Status.AWAITING_ACCEPTANCE],
    );
    // the buyer who filled to capacity cannot join again
    await f.viem.assertions.revertWithCustomError(f.join(id, f.buyers[1], 1), f.orders, "InvalidStatus");
    assert.equal(await f.bal(f.orders.address), 600n * USDC);
  });

  it("CT-009 join reverts at exactly the funding deadline but succeeds 1s before", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    const o = await f.order(id);
    await f.networkHelpers.time.setNextBlockTimestamp(o.fundingDeadline - 1n);
    await f.join(id, f.buyers[0], 1);
    await f.networkHelpers.time.setNextBlockTimestamp(o.fundingDeadline);
    await f.viem.assertions.revertWithCustomErrorWithArgs(f.join(id, f.buyers[0], 1), f.orders, "InvalidStatus", [id, Status.FAILED_MINIMUM]);
  });

  it("CT-006/CT-011 tier boundaries: price provisional until accepted, then fixed (FIN-05)", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    const expect = async (price: bigint, final: boolean) => {
      const [p, isFinal] = await f.orders.read.getClearingPrice([id]);
      assert.equal(p, price);
      assert.equal(isFinal, final);
    };
    await expect(100n * USDC, false);
    await f.join(id, f.buyers[0], 4);
    await expect(100n * USDC, false); // 4 < 5
    await f.join(id, f.buyers[1], 1);
    await expect(90n * USDC, false); // exactly 5
    await f.join(id, f.buyers[2], 4);
    await expect(90n * USDC, false); // 9
    await f.join(id, f.buyers[3], 1);
    await expect(80n * USDC, false); // exactly 10
    assert.equal(await f.orders.read.priceAtUnits([id, 9]), 90n * USDC);
    assert.equal(await f.orders.read.priceAtUnits([id, 20]), 80n * USDC);

    const o = await f.order(id);
    await f.networkHelpers.time.increaseTo(o.fundingDeadline);
    assert.equal(await f.status(id), Status.AWAITING_ACCEPTANCE);
    await f.viem.assertions.emitWithArgs(
      f.orders.write.acceptOrder([id], { account: f.merchant.account }),
      f.orders,
      "OrderAccepted",
      [id, f.merchant.account.address, 10, 80n * USDC, 800n * USDC, 200n * USDC],
    );
    await expect(80n * USDC, true);
    assert.equal(await f.status(id), Status.ACCEPTED);
    const after = await f.order(id);
    assert.equal(after.clearingPrice, 80n * USDC);
    assert.equal(after.merchantEntitlement, 800n * USDC);
  });

  it("FIN-06 acceptance: only merchant, only after close, strictly before deadline (CT-012, CT-013)", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    await f.join(id, f.buyers[0], 3);
    const o = await f.order(id);
    // still open: merchant cannot close a partially funded offer early
    await f.viem.assertions.revertWithCustomErrorWithArgs(
      f.orders.write.acceptOrder([id], { account: f.merchant.account }),
      f.orders,
      "InvalidStatus",
      [id, Status.OPEN],
    );
    await f.networkHelpers.time.increaseTo(o.fundingDeadline);
    for (const who of [f.outsider, f.payout, f.buyers[0]]) {
      await f.viem.assertions.revertWithCustomError(f.orders.write.acceptOrder([id], { account: who.account }), f.orders, "NotMerchant");
    }
    await f.networkHelpers.time.setNextBlockTimestamp(o.acceptanceDeadline);
    await f.viem.assertions.revertWithCustomErrorWithArgs(
      f.orders.write.acceptOrder([id], { account: f.merchant.account }),
      f.orders,
      "InvalidStatus",
      [id, Status.FAILED_ACCEPTANCE],
    );
  });

  it("acceptance succeeds at acceptanceDeadline - 1 and cannot be repeated", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    await f.join(id, f.buyers[0], 3);
    const o = await f.order(id);
    await f.networkHelpers.time.setNextBlockTimestamp(o.acceptanceDeadline - 1n);
    await f.orders.write.acceptOrder([id], { account: f.merchant.account });
    await f.viem.assertions.revertWithCustomError(f.orders.write.acceptOrder([id], { account: f.merchant.account }), f.orders, "InvalidStatus");
  });

  it("CT-007 sold-out order can be accepted before the original funding deadline", async () => {
    const f = await deployFixture();
    const id = await f.createOrder({ minUnits: 2, maxUnits: 5 }, [{ thresholdUnits: 5, pricePerUnit: 90n * USDC }]);
    await f.join(id, f.buyers[0], 5);
    const o = await f.order(id);
    assert.ok((await f.now()) < o.fundingDeadline);
    await f.orders.write.acceptOrder([id], { account: f.merchant.account });
    assert.equal((await f.order(id)).clearingPrice, 90n * USDC);
  });

  it("full accepted lifecycle: proceeds, rebates, exact balances (CT-014, CT-015, FIN-07, FIN-08)", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    const [b1, b2, b3] = f.buyers;
    const start = await Promise.all([b1, b2, b3].map((b) => f.bal(b.account.address)));
    await f.join(id, b1, 1);
    await f.join(id, b2, 2);
    await f.join(id, b3, 3); // total 6 -> 90
    const o = await f.order(id);
    await f.networkHelpers.time.increaseTo(o.fundingDeadline);
    await f.orders.write.acceptOrder([id], { account: f.merchant.account });

    assert.equal(await f.orders.read.getMerchantClaimableProceeds([id]), 540n * USDC);
    assert.deepEqual(await f.orders.read.getClaimableAmount([id, b3.account.address]), [30n * USDC, 0n]);

    const payoutBefore = await f.bal(f.payout.account.address);
    // anyone may trigger; funds only go to payout recipient
    await f.viem.assertions.emitWithArgs(
      f.orders.write.claimMerchantProceeds([id], { account: f.outsider.account }),
      f.orders,
      "MerchantProceedsClaimed",
      [id, f.payout.account.address, f.outsider.account.address, 540n * USDC],
    );
    assert.equal((await f.bal(f.payout.account.address)) - payoutBefore, 540n * USDC);
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimMerchantProceeds([id], { account: f.merchant.account }), f.orders, "AlreadyClaimed");
    assert.equal(await f.orders.read.getMerchantClaimableProceeds([id]), 0n);

    for (const [i, b] of [b1, b2, b3].entries()) {
      const units = BigInt(i + 1);
      await f.viem.assertions.emitWithArgs(
        f.orders.write.claimRebate([id], { account: b.account }),
        f.orders,
        "RebateClaimed",
        [id, b.account.address, units * 10n * USDC],
      );
      // net cost = units * 90
      assert.equal(start[i] - (await f.bal(b.account.address)), units * 90n * USDC);
      await f.viem.assertions.revertWithCustomError(f.orders.write.claimRebate([id], { account: b.account }), f.orders, "AlreadyClaimed");
      // CT-018 refund on accepted order reverts
      await f.viem.assertions.revertWithCustomError(f.orders.write.claimRefund([id], { account: b.account }), f.orders, "InvalidStatus");
    }
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimRebate([id], { account: f.outsider.account }), f.orders, "NoPosition");
    assert.equal(await f.bal(f.orders.address), 0n);
    assert.equal(await f.orders.read.totalLiabilities(), 0n);
    const fin = await f.order(id);
    assert.equal(fin.totalWithdrawn, fin.totalDeposits);
  });

  it("spec example: 5 buyers x 1 unit, tier at 5 -> 450 merchant / 10 each rebate", async () => {
    const f = await deployFixture();
    const id = await f.createOrder({ minUnits: 1, maxUnits: 5 }, [{ thresholdUnits: 5, pricePerUnit: 90n * USDC }]);
    for (const b of f.buyers) await f.join(id, b, 1);
    await f.orders.write.acceptOrder([id], { account: f.merchant.account });
    const o = await f.order(id);
    assert.equal(o.totalDeposits, 500_000_000n);
    assert.equal(o.merchantEntitlement, 450_000_000n);
    for (const b of f.buyers) assert.equal(await f.orders.read.getClaimableRebate([id, b.account.address]), 10_000_000n);
  });

  it("CT-016 zero rebate when no tier is reached: not claimable, consistent views", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    await f.join(id, f.buyers[0], 3);
    const o = await f.order(id);
    await f.networkHelpers.time.increaseTo(o.fundingDeadline);
    await f.orders.write.acceptOrder([id], { account: f.merchant.account });
    assert.equal((await f.order(id)).clearingPrice, 100n * USDC);
    assert.deepEqual(await f.orders.read.getClaimableAmount([id, f.buyers[0].account.address]), [0n, 0n]);
    const before = await f.bal(f.buyers[0].account.address);
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimRebate([id], { account: f.buyers[0].account }), f.orders, "NothingToClaim");
    assert.equal(await f.bal(f.buyers[0].account.address), before);
    await f.orders.write.claimMerchantProceeds([id], { account: f.merchant.account });
    assert.equal(await f.bal(f.orders.address), 0n);
  });

  it("CT-010 failed minimum: full refunds, merchant gets nothing (FIN-09, CT-019)", async () => {
    const f = await deployFixture();
    const id = await f.createOrder({ minUnits: 10 }, [{ thresholdUnits: 10, pricePerUnit: 90n * USDC }]);
    const [b1, b2] = f.buyers;
    const s1 = await f.bal(b1.account.address);
    await f.join(id, b1, 4);
    await f.join(id, b2, 5);
    const o = await f.order(id);
    // refund not possible while open
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimRefund([id], { account: b1.account }), f.orders, "InvalidStatus");
    await f.networkHelpers.time.increaseTo(o.fundingDeadline);
    assert.equal(await f.status(id), Status.FAILED_MINIMUM);
    await f.viem.assertions.revertWithCustomError(f.orders.write.acceptOrder([id], { account: f.merchant.account }), f.orders, "InvalidStatus");
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimMerchantProceeds([id], { account: f.merchant.account }), f.orders, "InvalidStatus");
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimRebate([id], { account: b1.account }), f.orders, "InvalidStatus");
    assert.deepEqual(await f.orders.read.getClaimableAmount([id, b1.account.address]), [0n, 400n * USDC]);
    await f.viem.assertions.emitWithArgs(f.orders.write.claimRefund([id], { account: b1.account }), f.orders, "RefundClaimed", [id, b1.account.address, 400n * USDC]);
    assert.equal(await f.bal(b1.account.address), s1);
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimRefund([id], { account: b1.account }), f.orders, "AlreadyClaimed");
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimRefund([id], { account: f.outsider.account }), f.orders, "NoPosition");
    await f.orders.write.claimRefund([id], { account: b2.account });
    assert.equal(await f.bal(f.orders.address), 0n);
    assert.equal(await f.orders.read.getMerchantClaimableProceeds([id]), 0n);
  });

  it("failed acceptance: minimum met but merchant missed deadline -> refunds only", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    await f.join(id, f.buyers[0], 6);
    const o = await f.order(id);
    await f.networkHelpers.time.increaseTo(o.fundingDeadline);
    assert.equal(await f.status(id), Status.AWAITING_ACCEPTANCE);
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimRefund([id], { account: f.buyers[0].account }), f.orders, "InvalidStatus");
    await f.networkHelpers.time.increaseTo(o.acceptanceDeadline);
    assert.equal(await f.status(id), Status.FAILED_ACCEPTANCE);
    await f.viem.assertions.revertWithCustomError(f.orders.write.acceptOrder([id], { account: f.merchant.account }), f.orders, "InvalidStatus");
    await f.viem.assertions.revertWithCustomError(f.orders.write.claimMerchantProceeds([id], { account: f.merchant.account }), f.orders, "InvalidStatus");
    await f.orders.write.claimRefund([id], { account: f.buyers[0].account });
    assert.equal(await f.bal(f.orders.address), 0n);
    // status is monotone after expiry
    await f.networkHelpers.time.increase(30 * 86400);
    assert.equal(await f.status(id), Status.FAILED_ACCEPTANCE);
  });

  it("CT-020/CT-021 cancellation only by merchant with zero contributions", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    await f.viem.assertions.revertWithCustomError(f.orders.write.cancelOrder([id], { account: f.outsider.account }), f.orders, "NotMerchant");
    await f.viem.assertions.emitWithArgs(f.orders.write.cancelOrder([id], { account: f.merchant.account }), f.orders, "OrderCancelled", [id, f.merchant.account.address]);
    assert.equal(await f.status(id), Status.CANCELLED);
    await f.viem.assertions.revertWithCustomError(f.join(id, f.buyers[0], 1), f.orders, "InvalidStatus");
    await f.viem.assertions.revertWithCustomError(f.orders.write.cancelOrder([id], { account: f.merchant.account }), f.orders, "InvalidStatus");

    const id2 = await f.createOrder();
    await f.join(id2, f.buyers[0], 1);
    await f.viem.assertions.revertWithCustomError(f.orders.write.cancelOrder([id2], { account: f.merchant.account }), f.orders, "AlreadyContributed");
    // expired empty order cannot be cancelled either (no money; status FAILED_MINIMUM)
    const id3 = await f.createOrder();
    await f.networkHelpers.time.increaseTo((await f.order(id3)).fundingDeadline);
    await f.viem.assertions.revertWithCustomError(f.orders.write.cancelOrder([id3], { account: f.merchant.account }), f.orders, "InvalidStatus");
  });

  it("CT-024 accounting is isolated across orders sharing buyers (FIN-12)", async () => {
    const f = await deployFixture();
    const a = await f.createOrder();
    const b = await f.createOrder({ minUnits: 15 }, [{ thresholdUnits: 15, pricePerUnit: 50n * USDC }]);
    const [b1, b2] = f.buyers;
    await f.join(a, b1, 5);
    await f.join(b, b1, 2);
    await f.join(a, b2, 1);
    await f.join(b, b2, 3);
    const oa = await f.order(a);
    await f.networkHelpers.time.increaseTo(oa.fundingDeadline);
    await f.orders.write.acceptOrder([a], { account: f.merchant.account }); // a: 6 units @ 90
    // b failed minimum
    assert.equal(await f.status(b), Status.FAILED_MINIMUM);
    await f.orders.write.claimRefund([b], { account: b1.account });
    assert.deepEqual(await f.orders.read.getClaimableAmount([a, b1.account.address]), [50n * USDC, 0n]);
    await f.orders.write.claimRebate([a], { account: b1.account });
    // refund on b did not consume a; rebate on a did not consume b2's refund on b
    assert.deepEqual(await f.orders.read.getClaimableAmount([b, b2.account.address]), [0n, 300n * USDC]);
    await f.orders.write.claimMerchantProceeds([a], { account: f.merchant.account });
    await f.orders.write.claimRebate([a], { account: b2.account });
    await f.orders.write.claimRefund([b], { account: b2.account });
    assert.equal(await f.bal(f.orders.address), 0n);
    assert.equal(await f.orders.read.totalLiabilities(), 0n);
  });

  it("CT-025 unsolicited token transfer does not inflate deposits or entitlements", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    await f.join(id, f.buyers[0], 3);
    await f.token.write.transfer([f.orders.address, 777n * USDC], { account: f.outsider.account });
    const o = await f.order(id);
    assert.equal(o.totalDeposits, 300n * USDC);
    assert.equal(await f.orders.read.totalLiabilities(), 300n * USDC);
    // a subsequent join still passes its own balance-delta check
    await f.join(id, f.buyers[1], 1);
    await f.networkHelpers.time.increaseTo(o.fundingDeadline);
    await f.orders.write.acceptOrder([id], { account: f.merchant.account });
    await f.orders.write.claimMerchantProceeds([id], { account: f.merchant.account });
    assert.equal(await f.orders.read.totalLiabilities(), 0n);
    assert.equal(await f.bal(f.orders.address), 777n * USDC); // surplus stays, cannot be swept by anyone
  });

  it("CT-028 largest allowed bounds: 10,000 units at max price, 8 tiers, bounded gas", async () => {
    const f = await deployFixture();
    const max = 10n ** 18n;
    // mint enough for one whale buyer
    await f.token.write.mint([f.buyers[0].account.address, max * 10_000n]);
    const tiers = Array.from({ length: 8 }, (_, i) => ({ thresholdUnits: 1250 * (i + 1), pricePerUnit: max - BigInt(i + 1) * 10n ** 15n }));
    const id = await f.createOrder({ baseUnitPrice: max, minUnits: 1, maxUnits: 10_000 }, tiers);
    const hash = await f.join(id, f.buyers[0], 10_000);
    const r = await f.publicClient.waitForTransactionReceipt({ hash });
    assert.ok(r.gasUsed < 200_000n, `join gas ${r.gasUsed}`);
    const ah = await f.orders.write.acceptOrder([id], { account: f.merchant.account });
    const ar = await f.publicClient.waitForTransactionReceipt({ hash: ah });
    assert.ok(ar.gasUsed < 150_000n, `accept gas ${ar.gasUsed}`);
    const o = await f.order(id);
    assert.equal(o.clearingPrice, tiers[7].pricePerUnit);
    assert.equal(o.totalDeposits, max * 10_000n);
    assert.equal(o.merchantEntitlement + (await f.orders.read.getClaimableRebate([id, f.buyers[0].account.address])), o.totalDeposits);
  });

  it("FIN-11 claim gas is independent of participant count", async () => {
    const f = await deployFixture();
    const gasOf = async (nBuyers: number) => {
      const id = await f.createOrder({ minUnits: 1, maxUnits: 100 }, [{ thresholdUnits: 1, pricePerUnit: 50n * USDC }]);
      for (let i = 0; i < nBuyers; i++) await f.join(id, f.buyers[i % 5], 1);
      await f.networkHelpers.time.increaseTo((await f.order(id)).fundingDeadline);
      await f.orders.write.acceptOrder([id], { account: f.merchant.account });
      const h = await f.orders.write.claimMerchantProceeds([id], { account: f.merchant.account });
      return (await f.publicClient.waitForTransactionReceipt({ hash: h })).gasUsed;
    };
    // Warm-up so the payout recipient's balance slot is already non-zero for both measurements;
    // otherwise the first claim pays a zero->non-zero SSTORE that has nothing to do with participant count.
    await gasOf(1);
    const small = await gasOf(1);
    const large = await gasOf(40);
    const diff = large > small ? large - small : small - large;
    assert.ok(diff < 5_000n, `gas small=${small} large=${large}`);
  });
});
