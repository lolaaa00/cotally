import { describe, it, expect } from "vitest";
import { keccak256, stringToBytes } from "viem";
import {
  canonicalize,
  parseCanonical,
  CanonicalizationError,
  commitOffer,
  verifyOfferIntegrity,
  DELIVERY_DISCLAIMER,
  parseTokenAmount,
  formatTokenAmount,
  priceAtUnits,
  validateOfferTerms,
  deriveStatus,
  OrderStatus,
  buildAuthMessage,
  rebateFor,
  depositFor,
} from "./index.js";

const baseOffer = {
  schema: "cotally.offer.v1",
  title: "Solidity security workshop seat",
  description: "Two-hour live online workshop covering reentrancy and token integration risks.",
  productType: "workshop",
  unitLabel: "seat",
  unitsOffered: 20,
  fulfilment: { method: "online_session", details: "Calendar invite sent to the address you provide off-chain.", timeline: "Within 7 days of acceptance" },
  merchantTerms: "No refunds after the session starts. Seats are non-transferable.",
  deliveryDisclaimer: DELIVERY_DISCLAIMER,
} as const;

describe("RFC 8785 canonicalisation — fixed vectors (META-01)", () => {
  // Vectors derived from RFC 8785 §3.2.3 sorting rules and ECMAScript string serialisation.
  const vectors: [unknown, string][] = [
    [{ b: 2, a: 1 }, '{"a":1,"b":2}'],
    [{ nested: { z: [3, { y: true, x: null }], a: "" } }, '{"nested":{"a":"","z":[3,{"x":null,"y":true}]}}'],
    [{ "€": "Euro", "\r": "CR", "1": "one", "ö": "o-umlaut", "😀": "emoji", "דּ": "hebrew" }, '{"\\r":"CR","1":"one","\u00f6":"o-umlaut","\u20ac":"Euro","\ud83d\ude00":"emoji","\ufb33":"hebrew"}'],
    [["\u0000\u001f", "\"\\", " "], '["\\u0000\\u001f","\\"\\\\"," "]'],
    [{ n: -9007199254740991, m: 0 }, '{"m":0,"n":-9007199254740991}'],
    ["café", '"café"'],
  ];
  it.each(vectors)("%j", (input, expected) => {
    expect(canonicalize(input)).toBe(expected);
  });

  it("rejects floats, -0, unsafe integers, NaN, undefined, bigint and lone surrogates", () => {
    for (const bad of [1.5, -0, 2 ** 53, NaN, Infinity, { a: undefined }, 1n, "\ud800", new Date()]) {
      expect(() => canonicalize(bad)).toThrow(CanonicalizationError);
    }
  });

  it("parseCanonical rejects duplicate keys, whitespace and unsorted keys", () => {
    expect(() => parseCanonical('{"a":1,"a":2}')).toThrow(/canonical/);
    expect(() => parseCanonical('{"a": 1}')).toThrow(/canonical/);
    expect(() => parseCanonical('{"b":1,"a":2}')).toThrow(/canonical/);
    expect(parseCanonical('{"a":2,"b":1}')).toEqual({ a: 2, b: 1 });
  });
});

describe("offer commitment and integrity", () => {
  it("equivalent inputs (key order, omitted optionals) give identical hashes", () => {
    const a = commitOffer(baseOffer);
    const reordered = Object.fromEntries(Object.entries(baseOffer).reverse());
    const b = commitOffer({ ...reordered, imageUrl: undefined });
    expect(b.canonicalJson).toBe(a.canonicalJson);
    expect(b.offerHash).toBe(a.offerHash);
    expect(a.offerHash).toBe(keccak256(stringToBytes(a.canonicalJson)));
  });

  it("pinned test vector — changing this hash breaks every existing on-chain commitment", () => {
    const a = commitOffer(baseOffer);
    expect(a.canonicalJson.startsWith('{"deliveryDisclaimer":')).toBe(true);
    // Cross-checked independently on 2026-11-20 with Foundry: `cast keccak '<canonical text>'`.
    expect(a.canonicalJson).toBe(
      '{"deliveryDisclaimer":"COTALLY settles payments on-chain only. Merchant acceptance does not prove delivery. Fulfilment is the merchant\'s off-chain responsibility.","description":"Two-hour live online workshop covering reentrancy and token integration risks.","fulfilment":{"details":"Calendar invite sent to the address you provide off-chain.","method":"online_session","timeline":"Within 7 days of acceptance"},"merchantTerms":"No refunds after the session starts. Seats are non-transferable.","productType":"workshop","schema":"cotally.offer.v1","title":"Solidity security workshop seat","unitLabel":"seat","unitsOffered":20}',
    );
    expect(a.offerHash).toBe("0xaa79673772d1a51e43f7d2b53addd42ed6d6d2a5483518a20f234e7d2bd01208");
  });

  it("any meaningful change invalidates the hash", () => {
    const a = commitOffer(baseOffer);
    for (const mutated of [
      { ...baseOffer, title: baseOffer.title + "!" },
      { ...baseOffer, unitsOffered: 21 },
      { ...baseOffer, fulfilment: { ...baseOffer.fulfilment, timeline: "Within 8 days of acceptance" } },
    ]) {
      expect(commitOffer(mutated).offerHash).not.toBe(a.offerHash);
    }
  });

  it("schema rejects unknown fields, http images, control characters and wrong disclaimer", () => {
    expect(() => commitOffer({ ...baseOffer, extra: 1 })).toThrow();
    expect(() => commitOffer({ ...baseOffer, imageUrl: "http://x.test/a.png" })).toThrow();
    expect(() => commitOffer({ ...baseOffer, imageUrl: "javascript:alert(1)" })).toThrow();
    expect(() => commitOffer({ ...baseOffer, title: "bad\u0007title" })).toThrow();
    expect(() => commitOffer({ ...baseOffer, deliveryDisclaimer: "guaranteed delivery" })).toThrow();
    expect(commitOffer({ ...baseOffer, imageUrl: "https://example.com/a.png" }).metadata.imageUrl).toBe("https://example.com/a.png");
  });

  it("verifyOfferIntegrity: VERIFIED / MISSING / MISMATCH / INVALID", () => {
    const a = commitOffer(baseOffer);
    expect(verifyOfferIntegrity(a.canonicalJson, a.offerHash).status).toBe("VERIFIED");
    expect(verifyOfferIntegrity(null, a.offerHash).status).toBe("METADATA_MISSING");
    const tampered = a.canonicalJson.replace("Solidity", "Rust");
    expect(verifyOfferIntegrity(tampered, a.offerHash).status).toBe("METADATA_HASH_MISMATCH");
    const notCanonical = JSON.stringify(JSON.parse(a.canonicalJson), null, 1);
    expect(verifyOfferIntegrity(notCanonical, keccak256(stringToBytes(notCanonical))).status).toBe("METADATA_INVALID");
  });
});

describe("money", () => {
  it("parses and formats exactly in base units", () => {
    expect(parseTokenAmount("100")).toBe(100_000_000n);
    expect(parseTokenAmount("0.000001")).toBe(1n);
    expect(parseTokenAmount("1,234.5")).toBe(1_234_500_000n);
    expect(() => parseTokenAmount("0.0000001")).toThrow();
    expect(() => parseTokenAmount("-1")).toThrow();
    expect(() => parseTokenAmount("1e3")).toThrow();
    expect(formatTokenAmount(1_234_500_000n)).toBe("1,234.50");
    expect(formatTokenAmount(1n)).toBe("0.000001");
    expect(formatTokenAmount(10n ** 18n * 10_000n)).toBe("10,000,000,000,000,000.00");
    // round-trip at scale with no float drift
    const big = 123_456_789_012_345_678n;
    expect(parseTokenAmount(formatTokenAmount(big, 6, { group: false }))).toBe(big);
  });
});

describe("pricing mirror", () => {
  const tiers = [{ thresholdUnits: 5, pricePerUnit: 90_000_000n }, { thresholdUnits: 10, pricePerUnit: 80_000_000n }];
  it("tier boundaries", () => {
    expect(priceAtUnits(100_000_000n, tiers, 4)).toBe(100_000_000n);
    expect(priceAtUnits(100_000_000n, tiers, 5)).toBe(90_000_000n);
    expect(priceAtUnits(100_000_000n, tiers, 9)).toBe(90_000_000n);
    expect(priceAtUnits(100_000_000n, tiers, 10)).toBe(80_000_000n);
    expect(depositFor(100_000_000n, 3)).toBe(300_000_000n);
    expect(rebateFor(100_000_000n, 80_000_000n, 3)).toBe(60_000_000n);
  });

  it("validation mirrors contract rules", () => {
    const now = 1_800_000_000;
    const ok = { baseUnitPrice: 100_000_000n, minUnits: 3, maxUnits: 20, tiers, fundingDeadline: now + 3600, acceptanceDeadline: now + 7200, nowSeconds: now };
    expect(validateOfferTerms(ok)).toEqual([]);
    expect(validateOfferTerms({ ...ok, tiers: [] }).map((i) => i.field)).toContain("tiers");
    expect(validateOfferTerms({ ...ok, tiers: [tiers[1]!, tiers[0]!] }).length).toBeGreaterThan(0);
    expect(validateOfferTerms({ ...ok, fundingDeadline: now + 59 }).map((i) => i.field)).toContain("fundingDeadline");
    expect(validateOfferTerms({ ...ok, acceptanceDeadline: ok.fundingDeadline + 59 }).map((i) => i.field)).toContain("acceptanceDeadline");
    expect(validateOfferTerms({ ...ok, maxUnits: 10_001 }).map((i) => i.field)).toContain("maxUnits");
    expect(validateOfferTerms({ ...ok, tiers: [{ thresholdUnits: 5, pricePerUnit: 100_000_000n }] }).map((i) => i.field)).toContain("tiers.0.pricePerUnit");
  });

  it("derived status mirrors the contract truth table", () => {
    const o = { cancelled: false, accepted: false, totalUnits: 3, minUnits: 3, maxUnits: 10, fundingDeadline: 100n, acceptanceDeadline: 200n };
    expect(deriveStatus(o, 99n)).toBe(OrderStatus.OPEN);
    expect(deriveStatus(o, 100n)).toBe(OrderStatus.AWAITING_ACCEPTANCE);
    expect(deriveStatus(o, 200n)).toBe(OrderStatus.FAILED_ACCEPTANCE);
    expect(deriveStatus({ ...o, totalUnits: 2 }, 100n)).toBe(OrderStatus.FAILED_MINIMUM);
    expect(deriveStatus({ ...o, totalUnits: 10 }, 50n)).toBe(OrderStatus.AWAITING_ACCEPTANCE);
    expect(deriveStatus({ ...o, accepted: true }, 500n)).toBe(OrderStatus.ACCEPTED);
    expect(deriveStatus({ ...o, cancelled: true }, 0n)).toBe(OrderStatus.CANCELLED);
  });
});

describe("auth message", () => {
  it("is deterministic and binds every field", () => {
    const f = {
      domain: "cotally.pages.dev",
      uri: "https://cotally.pages.dev",
      address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as const,
      chainId: 1983,
      nonce: "abcdefghijklmnop1234",
      action: "offer.metadata.submit" as const,
      subject: "0xAB",
      issuedAt: new Date("2026-11-20T00:00:00.000Z"),
      expiresAt: new Date("2026-11-20T00:05:00.000Z"),
    };
    const m = buildAuthMessage(f);
    expect(m).toBe(buildAuthMessage({ ...f }));
    expect(m).toContain("Chain ID: 1983");
    expect(m).toContain("urn:cotally:subject:0xab");
    expect(m).toContain("does not move funds");
    expect(buildAuthMessage({ ...f, chainId: 1990 })).not.toBe(m);
    expect(buildAuthMessage({ ...f, action: "merchant.profile.update" })).not.toBe(m);
  });
});
