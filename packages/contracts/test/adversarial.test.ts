import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { decodeErrorResult, keccak256, toHex } from "viem";
import { USDC, Status } from "../test-utils/helpers.js";

async function withToken(contractName: "FeeOnTransferToken" | "FalseReturnToken" | "PausableMockToken" | "NoReturnToken" | "ReentrantToken" | "DecimalsToken", args: unknown[] = []) {
  const { viem, networkHelpers } = await network.create();
  const [deployer, merchant, payout, b1, b2] = await viem.getWalletClients();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const token: any = await viem.deployContract(contractName as any, args as any);
  const orders = await viem.deployContract("CotallyOrders", [token.address]);
  for (const b of [b1, b2]) {
    await token.write.mint([b.account.address, 10_000n * USDC]);
    await token.write.approve([orders.address, 2n ** 255n], { account: b.account });
  }
  const now = BigInt(await networkHelpers.time.latest());
  const params = {
    payoutRecipient: payout.account.address,
    offerHash: keccak256(toHex("adv")),
    baseUnitPrice: 100n * USDC,
    minUnits: 1,
    maxUnits: 10,
    fundingDeadline: now + 3600n,
    acceptanceDeadline: now + 7200n,
  };
  const tiers = [{ thresholdUnits: 2, pricePerUnit: 90n * USDC }];
  await orders.write.createOrder([params, tiers], { account: merchant.account });
  return { viem, networkHelpers, token, orders, deployer, merchant, payout, b1, b2, params };
}

describe("CotallyOrders — adversarial tokens and attackers", () => {
  it("CT-022 rejects fee-on-transfer deposits (SEC-08)", async () => {
    const t = await withToken("FeeOnTransferToken");
    await t.viem.assertions.revertWithCustomErrorWithArgs(
      t.orders.write.joinOrder([1n, 1], { account: t.b1.account }),
      t.orders,
      "UnsupportedTokenBehaviour",
      [100n * USDC, 99n * USDC],
    );
    const o = await t.orders.read.getOrder([1n]);
    assert.equal(o.totalUnits, 0);
    assert.equal(await t.token.read.balanceOf([t.orders.address]), 0n);
  });

  it("CT-022 false-returning token: SafeERC20 reverts on join and on claim, state untouched", async () => {
    const t = await withToken("FalseReturnToken");
    await t.token.write.setFail([true]);
    await t.viem.assertions.revertWithCustomError(
      t.orders.write.joinOrder([1n, 1], { account: t.b1.account }),
      t.orders,
      "SafeERC20FailedOperation",
    );
    await t.token.write.setFail([false]);
    await t.orders.write.joinOrder([1n, 2], { account: t.b1.account });
    await t.networkHelpers.time.increaseTo(t.params.fundingDeadline);
    await t.orders.write.acceptOrder([1n], { account: t.merchant.account });
    await t.token.write.setFail([true]);
    await t.viem.assertions.revertWithCustomError(
      t.orders.write.claimRebate([1n], { account: t.b1.account }),
      t.orders,
      "SafeERC20FailedOperation",
    );
    // atomic: the claim flag was not persisted, so it can be retried once transfers work again
    assert.equal((await t.orders.read.getBuyerPosition([1n, t.b1.account.address])).rebateClaimed, false);
    await t.token.write.setFail([false]);
    await t.orders.write.claimRebate([1n], { account: t.b1.account });
    assert.equal((await t.orders.read.getBuyerPosition([1n, t.b1.account.address])).rebateClaimed, true);
  });

  it("paused token: claims fail atomically and remain claimable after unpause (residual risk)", async () => {
    const t = await withToken("PausableMockToken");
    await t.orders.write.joinOrder([1n, 1], { account: t.b1.account });
    await t.networkHelpers.time.increaseTo(t.params.fundingDeadline);
    assert.equal(Number(await t.orders.read.getOrderStatus([1n])), Status.AWAITING_ACCEPTANCE);
    await t.networkHelpers.time.increaseTo(t.params.acceptanceDeadline);
    await t.token.write.setPaused([true]);
    await t.viem.assertions.revertWithCustomError(t.orders.write.claimRefund([1n], { account: t.b1.account }), t.token, "TokenPaused");
    assert.deepEqual(await t.orders.read.getClaimableAmount([1n, t.b1.account.address]), [0n, 100n * USDC]);
    await t.token.write.setPaused([false]);
    await t.orders.write.claimRefund([1n], { account: t.b1.account });
    assert.equal(await t.token.read.balanceOf([t.orders.address]), 0n);
  });

  it("no-return-value (USDT-style) token is supported via SafeERC20", async () => {
    const t = await withToken("NoReturnToken");
    await t.orders.write.joinOrder([1n, 2], { account: t.b1.account });
    await t.orders.write.joinOrder([1n, 1], { account: t.b2.account });
    await t.networkHelpers.time.increaseTo(t.params.fundingDeadline);
    await t.orders.write.acceptOrder([1n], { account: t.merchant.account });
    await t.orders.write.claimMerchantProceeds([1n], { account: t.b2.account });
    await t.orders.write.claimRebate([1n], { account: t.b1.account });
    await t.orders.write.claimRebate([1n], { account: t.b2.account });
    assert.equal(await t.token.read.balanceOf([t.payout.account.address]), 270n * USDC);
    assert.equal(await t.token.read.balanceOf([t.orders.address]), 0n);
  });

  for (const [mode, label] of [[1, "rebate"], [3, "merchant proceeds"]] as const) {
    it(`CT-023 reentrancy during ${label} claim is blocked (SEC-01, SEC-02)`, async () => {
      const t = await withToken("ReentrantToken");
      await t.orders.write.joinOrder([1n, 2], { account: t.b1.account });
      await t.networkHelpers.time.increaseTo(t.params.fundingDeadline);
      await t.orders.write.acceptOrder([1n], { account: t.merchant.account });
      await t.token.write.arm([t.orders.address, mode, 1n]);
      const before = await t.token.read.balanceOf([t.orders.address]);
      if (mode === 1) await t.orders.write.claimRebate([1n], { account: t.b1.account });
      else await t.orders.write.claimMerchantProceeds([1n], { account: t.b1.account });
      assert.equal(await t.token.read.reentryAttempted(), true);
      assert.equal(await t.token.read.reentrySucceeded(), false);
      const err = decodeErrorResult({ abi: t.orders.abi, data: await t.token.read.lastRevertData() });
      assert.equal(err.errorName, "ReentrancyGuardReentrantCall");
      const paid = before - (await t.token.read.balanceOf([t.orders.address]));
      assert.equal(paid, mode === 1 ? 20n * USDC : 180n * USDC);
    });
  }

  it("CT-023 reentrancy during refund claim and during join is blocked", async () => {
    const t = await withToken("ReentrantToken");
    await t.token.write.arm([t.orders.address, 4, 1n]); // JOIN re-entry during transferFrom
    await t.orders.write.joinOrder([1n, 1], { account: t.b1.account });
    assert.equal(await t.token.read.reentrySucceeded(), false);
    assert.equal((await t.orders.read.getOrder([1n])).totalUnits, 1);
    await t.networkHelpers.time.increaseTo(t.params.acceptanceDeadline);
    await t.token.write.arm([t.orders.address, 2, 1n]);
    await t.orders.write.claimRefund([1n], { account: t.b1.account });
    assert.equal(await t.token.read.reentrySucceeded(), false);
    assert.equal(await t.token.read.balanceOf([t.orders.address]), 0n);
  });

  it("CT-029 arithmetic is decimals-agnostic (18-decimal token)", async () => {
    const t = await withToken("DecimalsToken", [18]);
    // order 1 uses 6-decimal-sized prices; it still settles exactly in base units
    await t.orders.write.joinOrder([1n, 3], { account: t.b1.account });
    await t.networkHelpers.time.increaseTo(t.params.fundingDeadline);
    await t.orders.write.acceptOrder([1n], { account: t.merchant.account });
    const o = await t.orders.read.getOrder([1n]);
    assert.equal(o.merchantEntitlement, 270n * USDC);
    assert.equal(await t.orders.read.getClaimableRebate([1n, t.b1.account.address]), 30n * USDC);
  });
});
