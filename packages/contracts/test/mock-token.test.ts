import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { USDC, deployFixture } from "../test-utils/helpers.js";

describe("MockQUSDC (test-only token)", () => {
  it("has 6 decimals, a clear test-only name and warning", async () => {
    const { viem } = await network.create();
    const [owner] = await viem.getWalletClients();
    const t = await viem.deployContract("MockQUSDC", [owner.account.address]);
    assert.equal(await t.read.decimals(), 6);
    assert.equal(await t.read.symbol(), "mQUSDC");
    assert.match(await t.read.name(), /TEST ONLY/);
    assert.match(await t.read.WARNING(), /not QUSDC/);
  });

  it("faucet is capped per call and mint is owner-only", async () => {
    const { viem } = await network.create();
    const [owner, user] = await viem.getWalletClients();
    const t = await viem.deployContract("MockQUSDC", [owner.account.address]);
    await t.write.faucet([10_000n * USDC], { account: user.account });
    assert.equal(await t.read.balanceOf([user.account.address]), 10_000n * USDC);
    await viem.assertions.revertWithCustomErrorWithArgs(t.write.faucet([10_000n * USDC + 1n], { account: user.account }), t, "FaucetLimitExceeded", [10_000n * USDC + 1n, 10_000n * USDC]);
    await viem.assertions.revertWithCustomError(t.write.mint([user.account.address, 1n], { account: user.account }), t, "OwnableUnauthorizedAccount");
  });

  it("getClaimableAmount returns zero for wallets without a position", async () => {
    const f = await deployFixture();
    const id = await f.createOrder();
    assert.deepEqual(await f.orders.read.getClaimableAmount([id, f.outsider.account.address]), [0n, 0n]);
    assert.equal(await f.orders.read.getClaimableRefund([id, f.outsider.account.address]), 0n);
  });
});
