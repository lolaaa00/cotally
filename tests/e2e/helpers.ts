import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, keccak256, toHex, decodeEventLog, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { cotallyOrdersAbi } from "../../packages/chain/dist/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const stack = () => JSON.parse(readFileSync(path.join(here, ".artifacts/stack.json"), "utf8")) as { rpcUrl: string; apiUrl: string; webOrigin: string; contractAddress: Address; paymentToken: Address };

export const ACCOUNTS = {
  merchant: { address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as Address, key: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" as const },
  buyerA: { address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as Address, key: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a" as const },
  buyerB: { address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906" as Address, key: "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6" as const },
  unfunded: { address: "0xa0Ee7A142d267C1f36714E4a8F75612F20a79720" as Address },
};

const chain = (rpcUrl: string) => ({ id: 31337, name: "local", nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [rpcUrl] } } }) as const;

export function chainTools() {
  const s = stack();
  const pub = createPublicClient({ chain: chain(s.rpcUrl), transport: http(s.rpcUrl) });
  const rpc = (method: string, params: unknown[] = []) => pub.request({ method: method as never, params: params as never });
  return {
    s,
    pub,
    now: async () => (await pub.getBlock()).timestamp,
    async travelTo(ts: bigint) {
      await rpc("evm_setNextBlockTimestamp", [toHex(ts)]);
      await rpc("evm_mine");
    },
    async order(id: bigint) {
      return pub.readContract({ address: s.contractAddress, abi: cotallyOrdersAbi, functionName: "getOrder", args: [id] });
    },
    /** Create an order directly (no metadata) for scenarios that need specific chain timing. */
    async createOrder(p: { min: number; max: number; base: bigint; tiers: { thresholdUnits: number; pricePerUnit: bigint }[]; fundingWindow?: number }) {
      const w = createWalletClient({ account: privateKeyToAccount(ACCOUNTS.merchant.key), chain: chain(s.rpcUrl), transport: http(s.rpcUrl) });
      const now = (await pub.getBlock()).timestamp;
      const fd = now + BigInt(p.fundingWindow ?? 600);
      const hash = await w.writeContract({
        address: s.contractAddress, abi: cotallyOrdersAbi, functionName: "createOrder",
        args: [{ payoutRecipient: ACCOUNTS.merchant.address, offerHash: keccak256(toHex(`e2e-${now}`)), baseUnitPrice: p.base, minUnits: p.min, maxUnits: p.max, fundingDeadline: fd, acceptanceDeadline: fd + 600n }, p.tiers],
      });
      const rc = await pub.waitForTransactionReceipt({ hash });
      const ev = rc.logs.map((l) => { try { return decodeEventLog({ abi: cotallyOrdersAbi, data: l.data, topics: l.topics }); } catch { return null; } }).find((e) => e?.eventName === "OrderCreated");
      return (ev!.args as { orderId: bigint }).orderId;
    },
    async indexNow() {
      await fetch(`${s.apiUrl}/__scheduled?cron=*/2+*+*+*+*`);
    },
  };
}
