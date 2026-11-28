import { network } from "hardhat";
import { keccak256, toHex, type Address } from "viem";

export const USDC = 1_000_000n; // 6 decimals
export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as Address;

export enum Status {
  OPEN = 0,
  AWAITING_ACCEPTANCE = 1,
  ACCEPTED = 2,
  FAILED_MINIMUM = 3,
  FAILED_ACCEPTANCE = 4,
  CANCELLED = 5,
}

export type Tier = { thresholdUnits: number; pricePerUnit: bigint };

export const OFFER_HASH = keccak256(toHex("cotally-test-offer"));
/** Caps large enough that ordinary tests never hit them; exposure tests deploy with small caps. */
export const TEST_CAPS = [10n ** 24n, 10n ** 24n] as const;

export async function deployFixture() {
  const conn = await network.create();
  const { viem, networkHelpers } = conn;
  const wallets = await viem.getWalletClients();
  const [deployer, merchant, payout, b1, b2, b3, b4, b5, outsider] = wallets;
  const publicClient = await viem.getPublicClient();

  const token = await viem.deployContract("MockQUSDC", [deployer.account.address]);
  const orders = await viem.deployContract("CotallyOrders", [token.address, ...TEST_CAPS]);

  const buyers = [b1, b2, b3, b4, b5];
  for (const b of [...buyers, outsider]) {
    await token.write.mint([b.account.address, 1_000_000n * USDC]);
    await token.write.approve([orders.address, 2n ** 255n], { account: b.account });
  }

  const now = async () => BigInt(await networkHelpers.time.latest());

  async function defaultParams(overrides: Partial<{
    payoutRecipient: Address;
    offerHash: `0x${string}`;
    baseUnitPrice: bigint;
    minUnits: number;
    maxUnits: number;
    fundingDeadline: bigint;
    acceptanceDeadline: bigint;
  }> = {}) {
    const t = await now();
    const fundingDeadline = overrides.fundingDeadline ?? t + 3600n;
    return {
      payoutRecipient: payout.account.address,
      offerHash: OFFER_HASH,
      baseUnitPrice: 100n * USDC,
      minUnits: 3,
      maxUnits: 20,
      fundingDeadline,
      acceptanceDeadline: overrides.acceptanceDeadline ?? fundingDeadline + 3600n,
      ...overrides,
    };
  }

  const defaultTiers: Tier[] = [
    { thresholdUnits: 5, pricePerUnit: 90n * USDC },
    { thresholdUnits: 10, pricePerUnit: 80n * USDC },
  ];

  async function createOrder(
    paramOverrides: Parameters<typeof defaultParams>[0] = {},
    tiers: Tier[] = defaultTiers,
  ): Promise<bigint> {
    const params = await defaultParams(paramOverrides);
    await orders.write.createOrder([params, tiers], { account: merchant.account });
    return await orders.read.orderCount();
  }

  async function join(orderId: bigint, buyer: (typeof wallets)[number], units: number) {
    return orders.write.joinOrder([orderId, units], { account: buyer.account });
  }

  async function order(orderId: bigint) {
    return orders.read.getOrder([orderId]);
  }

  async function status(orderId: bigint): Promise<Status> {
    return Number(await orders.read.getOrderStatus([orderId])) as Status;
  }

  async function bal(addr: Address) {
    return token.read.balanceOf([addr]);
  }

  return {
    conn,
    viem,
    networkHelpers,
    publicClient,
    wallets,
    deployer,
    merchant,
    payout,
    buyers,
    outsider,
    token,
    orders,
    now,
    defaultParams,
    defaultTiers,
    createOrder,
    join,
    order,
    status,
    bal,
  };
}

/** Deterministic PRNG (mulberry32) so fuzz failures are reproducible from the printed seed. */
export function prng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: <T>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)],
    bool: (p = 0.5) => next() < p,
  };
}

type Fixture = Awaited<ReturnType<typeof deployFixture>>;
/** Custom error names declared by CotallyOrders (typed from the generated ABI). */
export type OrdersError = Extract<Fixture["orders"]["abi"][number], { type: "error" }>["name"];
