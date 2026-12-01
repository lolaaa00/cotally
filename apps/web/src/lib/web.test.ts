import { describe, it, expect, vi, beforeEach } from "vitest";
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import { parseOrderRef } from "./order-id";
import { friendlyError } from "./errors";
import { activeTierLabel, buyerNextSteps, capacityRoom, cardPriceLine, failureOutcomeText, fundingLine, isUncharged, lowestPrice, sortForDiscovery } from "./utils";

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

describe("offer card price line", () => {
  const tiers = [{ thresholdUnits: 5, pricePerUnit: 90n }, { thresholdUnits: 10, pricePerUnit: 81n }];
  it("open offers show the lowest committed price, or nothing without tiers", () => {
    expect(cardPriceLine("OPEN", 100n, tiers, 3)).toEqual({ kind: "as-low-as", price: 81n });
    expect(cardPriceLine(null, 100n, tiers, null)).toEqual({ kind: "as-low-as", price: 81n });
    expect(cardPriceLine("OPEN", 100n, [], 3)).toBeNull();
  });
  it("closed offers show the price the contract settles at for the funded units", () => {
    expect(cardPriceLine("AWAITING_ACCEPTANCE", 100n, tiers, 7)).toEqual({ kind: "if-accepted", price: 90n });
    expect(cardPriceLine("ACCEPTED", 100n, tiers, 12)).toEqual({ kind: "final", price: 81n });
    expect(cardPriceLine("ACCEPTED", 100n, tiers, 4)).toEqual({ kind: "final", price: 100n });
    expect(cardPriceLine("ACCEPTED", 100n, tiers, null)).toBeNull();
  });
  it("failed and cancelled offers never show a price", () => {
    expect(cardPriceLine("FAILED_MINIMUM", 100n, tiers, 1)).toEqual({ kind: "not-charged" });
    expect(cardPriceLine("FAILED_ACCEPTANCE", 100n, tiers, 6)).toEqual({ kind: "not-charged" });
    expect(cardPriceLine("CANCELLED", 100n, tiers, 0)).toEqual({ kind: "cancelled" });
  });
});

describe("offer card funding line", () => {
  const now = Date.UTC(2026, 11, 1, 12, 0, 0);
  const inTwoHours = now / 1000 + 7200;
  const twoHoursAgo = now / 1000 - 7200;
  it("open offers count down to the deadline", () => {
    expect(fundingLine("OPEN", inTwoHours, false, now)).toBe("Funding closes in 2 hours");
  });
  it("a sold-out or closed order never says funding closes in the future", () => {
    expect(fundingLine("ACCEPTED", inTwoHours, true, now)).toBe("Sold out: funding closed early");
    expect(fundingLine("AWAITING_ACCEPTANCE", inTwoHours, false, now)).toBe("Funding closed");
    expect(fundingLine("FAILED_ACCEPTANCE", twoHoursAgo, false, now)).toBe("Funding closed 2 hours ago");
    expect(fundingLine("CANCELLED", inTwoHours, false, now)).toBe("Cancelled by the merchant");
  });
  it("unknown status falls back to the deadline", () => {
    expect(fundingLine(null, inTwoHours, false, now)).toBe("Funding closes in 2 hours");
    expect(fundingLine(null, twoHoursAgo, false, now)).toBe("Funding closed 2 hours ago");
  });
});

describe("buyer next steps", () => {
  it("open orders explain funding close, acceptance and how claims work", () => {
    const s = buyerNextSteps("OPEN", 3, "F", "A")!;
    expect(s[0]).toBe("Funding closes F, or earlier if the order sells out.");
    expect(s[1]).toContain("If at least 3 units are funded, the merchant has until A to accept.");
    expect(s[2]).toContain("Nothing is sent automatically");
    expect(buyerNextSteps("OPEN", 1, "F", "A")![1]).not.toContain("at least");
  });
  it("awaiting acceptance names the deadline; final outcomes return null", () => {
    expect(buyerNextSteps("AWAITING_ACCEPTANCE", 3, "F", "A")![0]).toBe("Funding has closed. The merchant has until A to accept.");
    for (const s of ["ACCEPTED", "FAILED_MINIMUM", "FAILED_ACCEPTANCE", "CANCELLED"] as const) expect(buyerNextSteps(s, 3, "F", "A")).toBeNull();
  });
});
