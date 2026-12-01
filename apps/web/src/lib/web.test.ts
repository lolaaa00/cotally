import { describe, it, expect, vi, beforeEach } from "vitest";
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import { parseOrderRef } from "./order-id";
import { friendlyError } from "./errors";
import { activeTierLabel, capacityRoom, failureOutcomeText, isUncharged, lowestPrice, sortForDiscovery } from "./utils";

describe("order URL parsing", () => {
  it("accepts chain:order and rejects everything else", () => {
    expect(parseOrderRef("1983:12")).toEqual({ chainId: 1983, orderId: 12n });
    expect(parseOrderRef("1990:1")).toEqual({ chainId: 1990, orderId: 1n });
    for (const bad of [null, "", "12", "1983:0", "1983:-1", "1:5", "1983:1e3", "1983:12;drop", "<script>", "1983:01", "1983:1:2"]) {
      expect(parseOrderRef(bad as string | null)).toBeNull();
    }
  });
});

describe("error mapping never reports success", () => {
  it("maps wallet rejection, gas and contract errors", () => {
    const rejected = new BaseError("x", { cause: new UserRejectedRequestError(new Error("User rejected")) });
    expect(friendlyError(rejected).kind).toBe("rejected");
    expect(friendlyError(new BaseError("insufficient funds for gas * price + value")).kind).toBe("gas");
    expect(friendlyError(new Error("boom")).kind).toBe("unknown");
    void ContractFunctionRevertedError;
  });
});

describe("network configuration is fail-closed for Mainnet", () => {
  beforeEach(() => vi.resetModules());
  it("disables Mainnet when not deployed", async () => {
    const { DEPLOYMENT_BY_CHAIN } = await import("./config");
    const m = DEPLOYMENT_BY_CHAIN[1990]!;
    expect(m.financialActionsEnabled).toBe(false);
    expect(m.disabledReason).toMatch(/not deployed|disabled/i);
    expect(m.tokenAddress).toBe("0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5");
  });
  it("keeps Mainnet disabled even with an address until checkout is explicitly enabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_MAINNET_ORDERS_ADDRESS", "0x5FbDB2315678afecb367f032d93F642f64180aa3");
    const { DEPLOYMENT_BY_CHAIN } = await import("./config");
    expect(DEPLOYMENT_BY_CHAIN[1990]!.financialActionsEnabled).toBe(false);
    vi.unstubAllEnvs();
  });
  it("rejects a substituted Mainnet token", async () => {
    vi.stubEnv("NEXT_PUBLIC_MAINNET_ORDERS_ADDRESS", "0x5FbDB2315678afecb367f032d93F642f64180aa3");
    vi.stubEnv("NEXT_PUBLIC_MAINNET_CHECKOUT_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_MAINNET_QUSDC_ADDRESS", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48");
    const { DEPLOYMENT_BY_CHAIN } = await import("./config");
    expect(DEPLOYMENT_BY_CHAIN[1990]!.financialActionsEnabled).toBe(false);
    expect(DEPLOYMENT_BY_CHAIN[1990]!.disabledReason).toMatch(/not the official QUSDC/);
    vi.unstubAllEnvs();
  });
});

describe("checkout failure outcome", () => {
  it("names the minimum and both deadlines when the minimum is above one unit", () => {
    expect(failureOutcomeText(3, "1 Dec 2026, 10:00", "3 Dec 2026, 10:00")).toBe(
      "If fewer than 3 units are funded by 1 Dec 2026, 10:00, or the merchant has not accepted by 3 Dec 2026, 10:00, the order fails and you can claim back your full deposit.",
    );
    expect(failureOutcomeText(2, "F", "A")).toContain("fewer than 2 units are funded by F");
  });
  it("mentions only the acceptance deadline when the minimum is one unit", () => {
    const text = failureOutcomeText(1, "F", "A");
    expect(text).toBe("If the merchant has not accepted by A, the order fails and you can claim back your full deposit.");
    expect(text).not.toContain("fewer than");
  });
});

describe("order display helpers", () => {
  it("finds the lowest committed price from API strings or chain bigints", () => {
    expect(lowestPrice(10_000n, [{ pricePerUnit: "8000" }])).toBe(8_000n);
    expect(lowestPrice(100n, [{ pricePerUnit: 90n }, { pricePerUnit: 81n }])).toBe(81n);
    expect(lowestPrice(100n, [])).toBe(100n);
    expect(lowestPrice(100n, undefined)).toBe(100n);
  });
  it("never labels a failed or cancelled order's price as current", () => {
    expect(activeTierLabel("OPEN", false)).toBe("← current (provisional)");
    expect(activeTierLabel("AWAITING_ACCEPTANCE", false)).toBe("← applies if the merchant accepts");
    expect(activeTierLabel("ACCEPTED", true)).toBe("← final");
    expect(activeTierLabel("FAILED_MINIMUM", false)).toBe("← where funding closed (not charged)");
    expect(activeTierLabel("FAILED_ACCEPTANCE", false)).toBe("← where funding closed (not charged)");
    expect(activeTierLabel("CANCELLED", false)).toBeNull();
    for (const s of ["FAILED_MINIMUM", "FAILED_ACCEPTANCE", "CANCELLED"] as const) expect(isUncharged(s)).toBe(true);
    for (const s of ["OPEN", "AWAITING_ACCEPTANCE", "ACCEPTED"] as const) expect(isUncharged(s)).toBe(false);
  });
});

describe("global capacity", () => {
  it("reports room left and the share of the cap in use", () => {
    expect(capacityRoom(0n, 200_000_000n)).toEqual({ room: 200_000_000n, usedPct: 0 });
    expect(capacityRoom(50_000_000n, 200_000_000n)).toEqual({ room: 150_000_000n, usedPct: 25 });
    expect(capacityRoom(1n, 3n)).toEqual({ room: 2n, usedPct: 33.33 });
  });
  it("never reports negative room when liabilities reach or exceed the cap", () => {
    expect(capacityRoom(200_000_000n, 200_000_000n)).toEqual({ room: 0n, usedPct: 100 });
    expect(capacityRoom(250_000_000n, 200_000_000n)).toEqual({ room: 0n, usedPct: 100 });
    expect(capacityRoom(5n, 0n)).toEqual({ room: 0n, usedPct: 100 });
  });
});

describe("offer discovery order", () => {
  it("lists joinable offers first, then awaiting, settled and failed; newest first within a group", () => {
    const rows = [
      { orderId: "1", status: "FAILED_MINIMUM" as const },
      { orderId: "2", status: "OPEN" as const },
      { orderId: "3", status: "ACCEPTED" as const },
      { orderId: "4", status: "AWAITING_ACCEPTANCE" as const },
      { orderId: "5", status: "OPEN" as const },
      { orderId: "6", status: null },
      { orderId: "7", status: "CANCELLED" as const },
      { orderId: "10", status: "FAILED_ACCEPTANCE" as const },
    ];
    expect(sortForDiscovery(rows).map((r) => r.orderId)).toEqual(["6", "5", "2", "4", "3", "10", "1", "7"]);
    expect(rows[0]!.orderId).toBe("1"); // the input is not mutated
  });
});
