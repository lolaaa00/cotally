import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { keccak256, toHex } from "viem";
import { USDC, Status } from "../test-utils/helpers.js";

const HASH = keccak256(toHex("exposure-test"));

async function setup(orderCap: bigint, totalCap: bigint) {
  const { viem, networkHelpers } = await network.create();
  const [deployer, merchant, payout, b1, b2, b3] = await viem.getWalletClients();
  const token = await viem.deployContract("IssuerBurnToken");
  const orders = await viem.deployContract("CotallyOrders", [token.address, orderCap, totalCap]);
  for (const b of [b1, b2, b3]) {
    await token.write.mint([b.account.address, 1_000n * USDC]);
    await token.write.approve([orders.address, 2n ** 255n], { account: b.account });
  }
  const create = async (base: bigint, minUnits: number, maxUnits: number, tier: { thresholdUnits: number; pricePerUnit: bigint }) => {
    const t = BigInt(await networkHelpers.time.latest());
    await orders.write.createOrder(
      [{ payoutRecipient: payout.account.address, offerHash: HASH, baseUnitPrice: base, minUnits, maxUnits, fundingDeadline: t + 3600n, acceptanceDeadline: t + 7200n }, [tier]],
      { account: merchant.account },
    );
    return orders.read.orderCount();
  };
  return { viem, networkHelpers, deployer, merchant, payout, buyers: [b1, b2, b3], token, orders, create };
}

describe("CotallyOrders — exposure caps and solvency (F-04 mitigation)", () => {
  it("rejects invalid caps at deployment and exposes the accepted caps", async () => {
    const { viem, token, orders } = await setup(10n * USDC, 10n * USDC);
    await viem.assertions.revertWithCustomError(viem.deployContract("CotallyOrders", [token.address, 0n, 10n * USDC]), orders, "InvalidExposureCaps");
    await viem.assertions.revertWithCustomError(viem.deployContract("CotallyOrders", [token.address, 10n * USDC, 10n * USDC - 1n]), orders, "InvalidExposureCaps");
    assert.equal(await orders.read.maxOrderDeposit(), 10n * USDC);
    assert.equal(await orders.read.maxTotalLiabilities(), 10n * USDC);
  });

  it("caps each order's potential deposits exactly at the limit", async () => {
    const s = await setup(5n * USDC, 25n * USDC);
    // 0.5 × 10 = 5.000000 is allowed; one more base unit of price is not.
    await s.create(500_000n, 1, 10, { thresholdUnits: 10, pricePerUnit: 400_000n });
    const t = BigInt(await s.networkHelpers.time.latest());
    await s.viem.assertions.revertWithCustomErrorWithArgs(
      s.orders.write.createOrder(
        [{ payoutRecipient: s.payout.account.address, offerHash: HASH, baseUnitPrice: 500_001n, minUnits: 1, maxUnits: 10, fundingDeadline: t + 3600n, acceptanceDeadline: t + 7200n }, [{ thresholdUnits: 10, pricePerUnit: 400_000n }]],
        { account: s.merchant.account },
      ),
      s.orders,
      "OrderDepositCapExceeded",
      [5_000_010n, 5n * USDC],
    );
  });

  it("caps total outstanding liabilities across orders and frees room as claims are paid", async () => {
    const s = await setup(10n * USDC, 10n * USDC);
    const [b1, b2] = s.buyers;
    const a = await s.create(1n * USDC, 1, 10, { thresholdUnits: 10, pricePerUnit: 900_000n });
    const b = await s.create(1n * USDC, 1, 5, { thresholdUnits: 5, pricePerUnit: 900_000n });
    await s.orders.write.joinOrder([a, 10], { account: b1.account }); // exactly at the cap
    assert.equal(await s.orders.read.totalLiabilities(), 10n * USDC);
    await s.viem.assertions.revertWithCustomErrorWithArgs(s.orders.write.joinOrder([b, 1], { account: b2.account }), s.orders, "LiabilityCapExceeded", [11n * USDC, 10n * USDC]);
    // Order A sold out: accept and pay the merchant; only the 1.0 rebate stays outstanding.
    await s.orders.write.acceptOrder([a], { account: s.merchant.account });
    await s.orders.write.claimMerchantProceeds([a]);
    assert.equal(await s.orders.read.totalLiabilities(), 1n * USDC);
    await s.orders.write.joinOrder([b, 5], { account: b2.account });
    assert.equal(await s.orders.read.totalLiabilities(), 6n * USDC);
  });

  it("refuses new deposits during a deficit; claims are first come, first served until the balance runs out", async () => {
    const s = await setup(100n * USDC, 100n * USDC);
    const [b1, b2, b3] = s.buyers;
    const a = await s.create(1n * USDC, 5, 10, { thresholdUnits: 10, pricePerUnit: 900_000n });
    const other = await s.create(1n * USDC, 1, 10, { thresholdUnits: 10, pricePerUnit: 900_000n });
    await s.orders.write.joinOrder([a, 2], { account: b1.account });
    await s.orders.write.joinOrder([a, 1], { account: b2.account });
    assert.deepEqual(await s.orders.read.solvency(), [3n * USDC, 3n * USDC, 0n]);

    // A privileged issuer burns 1.0 from the contract.
    await s.token.write.burnFrom([s.orders.address, 1n * USDC]);
    assert.deepEqual(await s.orders.read.solvency(), [2n * USDC, 3n * USDC, 1n * USDC]);
    await s.viem.assertions.revertWithCustomErrorWithArgs(s.orders.write.joinOrder([a, 1], { account: b3.account }), s.orders, "PoolInsolvent", [2n * USDC, 3n * USDC]);
    await s.viem.assertions.revertWithCustomErrorWithArgs(s.orders.write.joinOrder([other, 1], { account: b3.account }), s.orders, "PoolInsolvent", [2n * USDC, 3n * USDC]);

    // Minimum missed: the first claimant is paid in full, the next one cannot be paid.
    await s.networkHelpers.time.increase(3601);
    assert.equal(Number(await s.orders.read.getOrderStatus([a])), Status.FAILED_MINIMUM);
    await s.orders.write.claimRefund([a], { account: b1.account });
    await assert.rejects(s.orders.write.claimRefund([a], { account: b2.account }));
    assert.deepEqual(await s.orders.read.solvency(), [0n, 1n * USDC, 1n * USDC]);

    // If the shortfall is ever topped up, the remaining claim works and new deposits are accepted again.
    await s.token.write.mint([s.orders.address, 1n * USDC]);
    await s.orders.write.claimRefund([a], { account: b2.account });
    assert.deepEqual(await s.orders.read.solvency(), [0n, 0n, 0n]);
    const fresh = await s.create(1n * USDC, 1, 10, { thresholdUnits: 10, pricePerUnit: 900_000n });
    await s.orders.write.joinOrder([fresh, 1], { account: b3.account });
  });

  it("unsolicited surplus does not count as liability or block deposits", async () => {
    const s = await setup(10n * USDC, 10n * USDC);
    const a = await s.create(1n * USDC, 1, 10, { thresholdUnits: 10, pricePerUnit: 900_000n });
    await s.token.write.mint([s.orders.address, 50n * USDC]);
    await s.orders.write.joinOrder([a, 10], { account: s.buyers[0].account });
    assert.deepEqual(await s.orders.read.solvency(), [60n * USDC, 10n * USDC, 0n]);
  });
});
