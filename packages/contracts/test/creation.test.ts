import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { zeroHash } from "viem";
import { deployFixture, USDC, ZERO_ADDRESS, Status, OFFER_HASH, TEST_CAPS, type OrdersError } from "../test-utils/helpers.js";

describe("CotallyOrders — deployment and offer creation", () => {
  it("rejects a zero or code-less payment token at deployment (FIN-02)", async () => {
    const f = await deployFixture();
    await f.viem.assertions.revertWithCustomError(
      f.viem.deployContract("CotallyOrders", [ZERO_ADDRESS, ...TEST_CAPS]),
      f.orders,
      "InvalidPaymentToken",
    );
    await f.viem.assertions.revertWithCustomError(
      f.viem.deployContract("CotallyOrders", [f.outsider.account.address, ...TEST_CAPS]),
      f.orders,
      "InvalidPaymentToken",
    );
    assert.equal((await f.orders.read.paymentToken()).toLowerCase(), f.token.address.toLowerCase());
  });

  it("CT-001 stores terms, tiers and emits OrderCreated", async () => {
    const f = await deployFixture();
    const params = await f.defaultParams();
    const hash = await f.orders.write.createOrder([params, f.defaultTiers], { account: f.merchant.account });
    const receipt = await f.publicClient.waitForTransactionReceipt({ hash });
    assert.equal(receipt.status, "success");
    const events = await f.orders.getEvents.OrderCreated({}, { fromBlock: receipt.blockNumber });
    assert.equal(events.length, 1);
    const ev = events[0].args;
    assert.equal(ev.orderId, 1n);
    assert.equal(ev.merchant?.toLowerCase(), f.merchant.account.address.toLowerCase());
    assert.equal(ev.payoutRecipient?.toLowerCase(), f.payout.account.address.toLowerCase());
    assert.equal(ev.offerHash, OFFER_HASH);
    assert.equal(ev.baseUnitPrice, 100n * USDC);
    assert.deepEqual(ev.tiers, f.defaultTiers);

    const o = await f.order(1n);
    assert.equal(o.merchant.toLowerCase(), f.merchant.account.address.toLowerCase());
    assert.equal(o.minUnits, 3);
    assert.equal(o.maxUnits, 20);
    assert.equal(o.totalUnits, 0);
    assert.equal(o.totalDeposits, 0n);
    assert.equal(o.clearingPrice, 0n);
    assert.equal(o.tierCount, 2);
    assert.deepEqual(await f.orders.read.getTiers([1n]), f.defaultTiers);
    assert.equal(await f.status(1n), Status.OPEN);
    // no tokens moved
    assert.equal(await f.bal(f.orders.address), 0n);
  });

  it("assigns monotonic IDs and rejects unknown IDs (CT-026)", async () => {
    const f = await deployFixture();
    assert.equal(await f.createOrder(), 1n);
    assert.equal(await f.createOrder(), 2n);
    for (const id of [0n, 3n, 2n ** 200n]) {
      await f.viem.assertions.revertWithCustomErrorWithArgs(
        f.orders.read.getOrderStatus([id]),
        f.orders,
        "OrderNotFound",
        [id],
      );
    }
    await f.viem.assertions.revertWithCustomError(f.join(99n, f.buyers[0], 1), f.orders, "OrderNotFound");
  });

  it("CT-002 rejects zero price, hash, recipient and bad min/max", async () => {
    const f = await deployFixture();
    const m = { account: f.merchant.account };
    const bad = async (o: Parameters<typeof f.defaultParams>[0], err: OrdersError, tiers = f.defaultTiers) =>
      f.viem.assertions.revertWithCustomError(
        f.orders.write.createOrder([await f.defaultParams(o), tiers], m),
        f.orders,
        err,
      );
    await bad({ payoutRecipient: ZERO_ADDRESS }, "InvalidPayoutRecipient");
    await bad({ payoutRecipient: f.orders.address }, "InvalidPayoutRecipient");
    await bad({ payoutRecipient: f.token.address }, "InvalidPayoutRecipient");
    await bad({ offerHash: zeroHash }, "InvalidOfferHash");
    await bad({ baseUnitPrice: 0n }, "InvalidBasePrice");
    await bad({ baseUnitPrice: 10n ** 18n + 1n }, "InvalidBasePrice");
    await bad({ minUnits: 0 }, "InvalidUnitBounds");
    await bad({ minUnits: 10, maxUnits: 9 }, "InvalidUnitBounds", [{ thresholdUnits: 10, pricePerUnit: 1n }]);
    await bad({ maxUnits: 10_001 }, "InvalidUnitBounds");
    assert.equal(await f.orders.read.orderCount(), 0n);
  });

  it("CT-003 rejects empty, excessive, unsorted, duplicate and invalid tiers", async () => {
    const f = await deployFixture();
    const m = { account: f.merchant.account };
    const p = await f.defaultParams();
    const bad = (tiers: { thresholdUnits: number; pricePerUnit: bigint }[], err: OrdersError) =>
      f.viem.assertions.revertWithCustomError(f.orders.write.createOrder([p, tiers], m), f.orders, err);

    await bad([], "InvalidTierCount");
    const nine = Array.from({ length: 9 }, (_, i) => ({ thresholdUnits: 3 + i, pricePerUnit: (99n - BigInt(i)) * USDC }));
    await bad(nine, "InvalidTierCount");
    await bad([{ thresholdUnits: 10, pricePerUnit: 90n * USDC }, { thresholdUnits: 5, pricePerUnit: 80n * USDC }], "InvalidTierThreshold");
    await bad([{ thresholdUnits: 5, pricePerUnit: 90n * USDC }, { thresholdUnits: 5, pricePerUnit: 80n * USDC }], "InvalidTierThreshold");
    await bad([{ thresholdUnits: 2, pricePerUnit: 90n * USDC }], "InvalidTierThreshold"); // below min
    await bad([{ thresholdUnits: 21, pricePerUnit: 90n * USDC }], "InvalidTierThreshold"); // above max
    await bad([{ thresholdUnits: 5, pricePerUnit: 100n * USDC }], "InvalidTierPrice"); // not below base
    await bad([{ thresholdUnits: 5, pricePerUnit: 0n }], "InvalidTierPrice");
    await bad([{ thresholdUnits: 5, pricePerUnit: 90n * USDC }, { thresholdUnits: 10, pricePerUnit: 90n * USDC }], "InvalidTierPrice");
    await bad([{ thresholdUnits: 5, pricePerUnit: 80n * USDC }, { thresholdUnits: 10, pricePerUnit: 85n * USDC }], "InvalidTierPrice");

    // exactly MAX_TIERS (8) is accepted
    const eight = nine.slice(0, 8);
    await f.orders.write.createOrder([p, eight], m);
    assert.equal(await f.orders.read.orderCount(), 1n);
  });

  it("CT-004 enforces funding / acceptance window boundaries exactly", async () => {
    const f = await deployFixture();
    const m = { account: f.merchant.account };
    const tiers = f.defaultTiers;
    const nextTs = async () => (await f.now()) + 1n; // timestamp of the next mined block

    const attempt = async (fd: bigint, ad: bigint) => {
      const ts = await nextTs();
      await f.networkHelpers.time.setNextBlockTimestamp(ts);
      const p = await f.defaultParams({ fundingDeadline: ts + fd, acceptanceDeadline: ts + fd + ad });
      return f.orders.write.createOrder([p, tiers], m);
    };
    const reverts = async (fd: bigint, ad: bigint, err: OrdersError) => {
      const ts = (await f.now()) + 1n;
      await f.networkHelpers.time.setNextBlockTimestamp(ts);
      const p = { ...(await f.defaultParams()), fundingDeadline: ts + fd, acceptanceDeadline: ts + fd + ad };
      await f.viem.assertions.revertWithCustomError(f.orders.write.createOrder([p, tiers], m), f.orders, err);
    };

    await reverts(0n, 3600n, "InvalidFundingDeadline");
    await reverts(59n, 3600n, "InvalidFundingDeadline");
    await attempt(60n, 60n); // min funding window, min acceptance window
    await reverts(30n * 86400n + 1n, 3600n, "InvalidFundingDeadline");
    await attempt(30n * 86400n, 7n * 86400n); // max/max
    await reverts(3600n, 59n, "InvalidAcceptanceDeadline");
    await reverts(3600n, 0n, "InvalidAcceptanceDeadline");
    await reverts(3600n, 7n * 86400n + 1n, "InvalidAcceptanceDeadline");
    assert.equal(await f.orders.read.orderCount(), 2n);
  });

  it("FIN-01 exposes no function that mutates terms after creation", async () => {
    const f = await deployFixture();
    const writes = f.orders.abi
      .filter((x) => x.type === "function" && !["view", "pure"].includes(String((x as { stateMutability?: string }).stateMutability)))
      .map((x) => (x as { name: string }).name)
      .sort();
    assert.deepEqual(writes, [
      "acceptOrder",
      "cancelOrder",
      "claimMerchantProceeds",
      "claimRebate",
      "claimRefund",
      "createOrder",
      "joinOrder",
    ]);
    // FIN-10: no owner / admin / upgrade / sweep surface at all
    const names = f.orders.abi.filter((x) => x.type === "function").map((x) => (x as { name: string }).name);
    for (const forbidden of ["owner", "transferOwnership", "withdraw", "sweep", "upgradeTo", "pause", "setToken"]) {
      assert.ok(!names.includes(forbidden), `unexpected ${forbidden}`);
    }
  });
});
