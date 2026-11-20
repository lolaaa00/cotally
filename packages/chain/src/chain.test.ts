import { describe, it, expect } from "vitest";
import { encodeAbiParameters, encodeEventTopics, type Log } from "viem";
import { cotallyOrdersAbi, decodeOrderLogs, orderIdFromReceipt, NETWORKS, DEPLOYMENTS, explorerTxUrl, MAINNET_QUSDC_ADDRESS } from "./index.js";

const contract = "0x5FbDB2315678afecb367f032d93F642f64180aa3" as const;
const other = "0x0000000000000000000000000000000000000bad" as const;

function createdLog(address: `0x${string}`, orderId: bigint): Log {
  const topics = encodeEventTopics({
    abi: cotallyOrdersAbi,
    eventName: "OrderCreated",
    args: { orderId, merchant: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8", payoutRecipient: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" },
  });
  const data = encodeAbiParameters(
    [
      { type: "bytes32" }, { type: "uint128" }, { type: "uint32" }, { type: "uint32" }, { type: "uint64" }, { type: "uint64" },
      { type: "tuple[]", components: [{ type: "uint32", name: "thresholdUnits" }, { type: "uint128", name: "pricePerUnit" }] },
    ],
    [`0x${"11".repeat(32)}`, 100n, 1, 5, 1000n, 2000n, [{ thresholdUnits: 5, pricePerUnit: 90n }]],
  );
  return {
    address, topics: topics as Log["topics"], data, blockNumber: 10n, blockHash: `0x${"22".repeat(32)}`,
    transactionHash: `0x${"33".repeat(32)}`, logIndex: 0, transactionIndex: 0, removed: false,
  } as Log;
}

describe("chain helpers", () => {
  it("network identities are exact", () => {
    expect(NETWORKS[1983].chain.rpcUrls.default.http[0]).toBe("https://rpc1testnet.qie.digital/");
    expect(NETWORKS[1990].chain.rpcUrls.default.http[0]).toBe("https://rpc1mainnet.qie.digital/");
    expect(NETWORKS[1990].isProductionValue).toBe(true);
    expect(NETWORKS[1983].isProductionValue).toBe(false);
    expect(MAINNET_QUSDC_ADDRESS).toBe("0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5");
    expect(explorerTxUrl(1983, "0xab")).toBe("https://testnet.qie.digital/tx/0xab");
    expect(explorerTxUrl(1, "0xab")).toBeNull();
  });

  it("manifests never claim an unperformed deployment", () => {
    for (const m of Object.values(DEPLOYMENTS)) {
      if (m.status === "NOT_DEPLOYED") {
        expect(m.contractAddress).toBeNull();
        expect(m.deploymentTransaction).toBeNull();
      } else {
        expect(m.contractAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
        expect(m.deploymentTransaction).toMatch(/^0x[0-9a-f]{64}$/);
      }
    }
    // a Mainnet deployment must never use a token other than official QUSDC
    if (DEPLOYMENTS.mainnet.paymentToken) expect(DEPLOYMENTS.mainnet.paymentToken).toBe(MAINNET_QUSDC_ADDRESS);
  });

  it("decodes only logs from the configured contract", () => {
    const logs = [createdLog(contract, 7n), createdLog(other, 99n)];
    const ev = decodeOrderLogs(logs, contract);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.args.orderId).toBe(7n);
  });

  it("orderIdFromReceipt requires success and a matching event", () => {
    const base = { status: "success", logs: [createdLog(contract, 3n)] } as never;
    expect(orderIdFromReceipt(base, contract).orderId).toBe(3n);
    expect(() => orderIdFromReceipt({ status: "reverted", logs: [] } as never, contract)).toThrow(/reverted/);
    expect(() => orderIdFromReceipt({ status: "success", logs: [createdLog(other, 3n)] } as never, contract)).toThrow(/No OrderCreated/);
  });
});
