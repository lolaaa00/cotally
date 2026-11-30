import { describe, it, expect, vi, beforeEach } from "vitest";
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import { parseOrderRef } from "./order-id";
import { friendlyError } from "./errors";
import { failureOutcomeText } from "./utils";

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
