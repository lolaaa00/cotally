import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import { commitOffer, DELIVERY_DISCLAIMER } from "@cotally/shared";
import { createApp } from "../src/app.js";
import { loadConfig, type Bindings } from "../src/env.js";
import { runIndexer, REORG_ROLLBACK_BLOCKS } from "../src/indexer.js";
import { RpcError } from "../src/rpc.js";
import { FakeChain, CONTRACT, MERCHANT, BUYER } from "./fake-chain.js";

const ORIGIN = "https://app.cotally.test";
// Hardhat default dev keys (public, test-only).
const merchantAcct = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const otherAcct = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");

const offer = commitOffer({
  schema: "cotally.offer.v1",
  title: "Design system licence seat",
  description: "One seat of a Figma design-system licence, delivered by email invitation.",
  productType: "licence_seat",
  unitLabel: "seat",
  unitsOffered: 10,
  fulfilment: { method: "email", details: "Invitation sent to the email you share with the merchant.", timeline: "Within 3 days" },
  merchantTerms: "Licence is non-transferable. Support by email for 30 days.",
  deliveryDisclaimer: DELIVERY_DISCLAIMER,
});

let chain: FakeChain;
let clock: Date;
const e = env as unknown as Bindings;

function app() {
  return createApp({ rpcFactory: () => chain, now: () => clock });
}
async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await app().fetch(
    new Request(`https://api.cotally.test/api/v1${path}`, {
      method,
      headers: { "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": `ip-${Math.random()}`, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    e,
  );
  return { status: res.status, json: (await res.json()) as { data: any; error: any; meta: any } };
}
async function challenge(address: string, action: string, subject: string, chainId = 1983) {
  const r = await call("POST", "/auth/challenge", { address, chainId, action, subject });
  expect(r.status).toBe(201);
  return r.json.data as { nonce: string; message: string };
}

const TABLES = ["order_snapshots", "offers", "offer_metadata", "chain_events", "indexer_cursors", "indexer_health", "reconciliation_journal", "auth_nonces", "merchant_profiles", "feedback", "public_metrics", "rate_limits"];

beforeEach(async () => {
  await e.DB.batch(TABLES.map((t) => e.DB.prepare(`DELETE FROM ${t}`)));
  chain = new FakeChain();
  clock = new Date("2026-11-20T12:00:00.000Z");
});

describe("configuration", () => {
  it("fails fast with field names but no secret values", () => {
    expect(() => loadConfig({ ...e, QIE_CHAIN_ID: "1" })).toThrow(/QIE_CHAIN_ID/);
    expect(() => loadConfig({ ...e, ENVIRONMENT: "production", QIE_CHAIN_ID: "1983" })).toThrow(/Mainnet/);
    expect(() => loadConfig({ ...e, QIE_RPC_URL: "http://evil.example" })).toThrow(/https/);
    expect(() => loadConfig({ ...e, INDEXER_BLOCK_BATCH_SIZE: "20000" })).toThrow(/INDEXER|batchSize/);
    const cfg = loadConfig({ ...e, RATE_LIMIT_SALT: "super-secret" });
    expect(cfg.indexerEnabled).toBe(true);
  });

  it("accepts only exact https read-only origins", () => {
    expect(loadConfig({ ...e, READONLY_FRONTEND_ORIGINS: "https://preview.cotally.test" }).readOnlyOrigins).toEqual(["https://preview.cotally.test"]);
    expect(loadConfig(e).readOnlyOrigins).toEqual([]);
    for (const bad of ["*", "https://*.pages.dev", "http://preview.cotally.test", "https://preview.cotally.test/", "https://preview.cotally.test/path"]) {
      expect(() => loadConfig({ ...e, READONLY_FRONTEND_ORIGINS: bad }), bad).toThrow(/READONLY_FRONTEND_ORIGINS|readOnlyOrigins/);
    }
  });
});

describe("read-only preview origin", () => {
  const PREVIEW = "https://preview.cotally.test";
  const withPreview = { ...e, READONLY_FRONTEND_ORIGINS: PREVIEW } as Bindings;
  const send = (method: string, path: string, headers: Record<string, string>, body?: string) =>
    app().fetch(new Request(`https://api.cotally.test/api/v1${path}`, { method, headers: { "cf-connecting-ip": `ip-${Math.random()}`, ...headers }, body }), withPreview);

  it("gets CORS for GET and GET preflights", async () => {
    const get = await send("GET", "/health", { origin: PREVIEW });
    expect(get.headers.get("access-control-allow-origin")).toBe(PREVIEW);
    const pre = await send("OPTIONS", "/offers?chainId=1983", { origin: PREVIEW, "access-control-request-method": "GET", "access-control-request-headers": "content-type" });
    expect(pre.headers.get("access-control-allow-origin")).toBe(PREVIEW);
  });

  it("cannot write: no CORS for write preflights and writeGuard refuses the origin", async () => {
    for (const m of ["POST", "PUT"]) {
      const pre = await send("OPTIONS", "/auth/challenge", { origin: PREVIEW, "access-control-request-method": m, "access-control-request-headers": "content-type" });
      expect(pre.headers.get("access-control-allow-origin")).toBeNull();
    }
    const post = await send("POST", "/auth/challenge", { origin: PREVIEW, "content-type": "application/json" }, JSON.stringify({ address: merchantAcct.address, chainId: 1983, action: "offer.metadata.submit", subject: "x" }));
    expect(post.status).toBe(403);
    expect(((await post.json()) as { error: { code: string } }).error.code).toBe("FORBIDDEN_ORIGIN");
    expect(post.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("leaves full origins unchanged and rejects other origins", async () => {
    expect((await send("GET", "/health", { origin: ORIGIN })).headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const pre = await send("OPTIONS", "/auth/challenge", { origin: ORIGIN, "access-control-request-method": "POST" });
    expect(pre.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    for (const o of ["https://evil.example", "https://x.cotally.test", "https://preview.cotally.test.evil.example"]) {
      expect((await send("GET", "/health", { origin: o })).headers.get("access-control-allow-origin")).toBeNull();
    }
  });
});

describe("health and status", () => {
  it("reports RPC chain identity and DB", async () => {
    const r = await call("GET", "/health");
    expect(r.status).toBe(200);
    expect(r.json.data.rpc).toEqual({ ok: true, chainId: 1983 });
    chain.chain = 1990;
    expect((await call("GET", "/health")).json.data.rpc.ok).toBe(false);
  });
  it("indexer status is honest before any run", async () => {
    const r = await call("GET", "/indexer/status");
    expect(r.json.data.state).toBe("NEVER_RUN");
    expect(r.json.data.stale).toBe(true);
  });
});

describe("wallet-signed metadata (META-02)", () => {
  it("accepts a correctly signed submission and stores immutable content", async () => {
    const ch = await challenge(merchantAcct.address, "offer.metadata.submit", offer.offerHash);
    expect(ch.message).toContain("Chain ID: 1983");
    expect(ch.message).toContain("app.cotally.test wants you to sign in");
    const signature = await merchantAcct.signMessage({ message: ch.message });
    const r = await call("POST", "/offers/metadata", { canonicalJson: offer.canonicalJson, offerHash: offer.offerHash, address: merchantAcct.address, chainId: 1983, nonce: ch.nonce, signature });
    expect(r.status).toBe(201);
    expect(r.json.data.stored).toBe("created");
    // replay of the same signed payload is rejected
    const replay = await call("POST", "/offers/metadata", { canonicalJson: offer.canonicalJson, offerHash: offer.offerHash, address: merchantAcct.address, chainId: 1983, nonce: ch.nonce, signature });
    expect(replay.status).toBe(401);
    expect(replay.json.error.code).toBe("AUTH_CHALLENGE_INVALID");
    // served bytes are exactly the committed bytes
    const got = await call("GET", `/metadata/${offer.offerHash}`);
    expect(got.json.data.canonicalJson).toBe(offer.canonicalJson);
  });

  it("rejects signer mismatch, wrong chain/subject/origin, expiry; does not burn nonce on bad content", async () => {
    const ch = await challenge(merchantAcct.address, "offer.metadata.submit", offer.offerHash);
    const forged = await otherAcct.signMessage({ message: ch.message });
    const base = { canonicalJson: offer.canonicalJson, offerHash: offer.offerHash, address: merchantAcct.address, chainId: 1983, nonce: ch.nonce };
    expect((await call("POST", "/offers/metadata", { ...base, signature: forged })).json.error.code).toBe("SIGNER_MISMATCH");
    // claiming to be the other wallet with the merchant's nonce
    expect((await call("POST", "/offers/metadata", { ...base, address: otherAcct.address, signature: forged })).json.error.code).toBe("AUTH_CHALLENGE_INVALID");
    const good = await merchantAcct.signMessage({ message: ch.message });
    expect((await call("POST", "/offers/metadata", { ...base, chainId: 1990, signature: good })).json.error.message).toMatch(/serves chain 1983/);
    // tampered content is rejected before the nonce is consumed
    const tampered = offer.canonicalJson.replace("Figma", "Sketch");
    expect((await call("POST", "/offers/metadata", { ...base, canonicalJson: tampered, signature: good })).json.error.code).toBe("METADATA_HASH_MISMATCH");
    expect((await call("POST", "/offers/metadata", { ...base, signature: good }, { origin: "http://localhost:3000" })).json.error.code).toBe("AUTH_CHALLENGE_INVALID");
    clock = new Date(clock.getTime() + 301_000);
    expect((await call("POST", "/offers/metadata", { ...base, signature: good })).json.error.message).toMatch(/expired/);
  });

  it("concurrent use of one nonce succeeds at most once", async () => {
    const ch = await challenge(merchantAcct.address, "offer.metadata.submit", offer.offerHash);
    const signature = await merchantAcct.signMessage({ message: ch.message });
    const body = { canonicalJson: offer.canonicalJson, offerHash: offer.offerHash, address: merchantAcct.address, chainId: 1983, nonce: ch.nonce, signature };
    const results = await Promise.all([call("POST", "/offers/metadata", body), call("POST", "/offers/metadata", body), call("POST", "/offers/metadata", body)]);
    expect(results.filter((r) => r.status < 300)).toHaveLength(1);
  });

  it("rejects non-canonical or schema-invalid JSON and disallowed origins", async () => {
    const ch = await challenge(merchantAcct.address, "offer.metadata.submit", offer.offerHash);
    const signature = await merchantAcct.signMessage({ message: ch.message });
    const pretty = JSON.stringify(JSON.parse(offer.canonicalJson), null, 2);
    expect((await call("POST", "/offers/metadata", { canonicalJson: pretty, offerHash: offer.offerHash, address: merchantAcct.address, chainId: 1983, nonce: ch.nonce, signature })).status).toBe(400);
    expect((await call("POST", "/auth/challenge", { address: merchantAcct.address, chainId: 1983, action: "offer.metadata.submit", subject: "x" }, { origin: "https://evil.example" })).json.error.code).toBe("FORBIDDEN_ORIGIN");
    const noOrigin = await app().fetch(new Request("https://api.cotally.test/api/v1/feedback", { method: "POST", body: "{}" }), e);
    expect(noOrigin.status).toBe(403);
  });
});

describe("offer linking requires chain proof", () => {
  it("links only from a successful receipt with an OrderCreated log from the configured contract", async () => {
    const tx = chain.createOrder(150n, 1n, offer.offerHash);
    const r = await call("POST", "/offers/link", { chainId: 1983, contractAddress: CONTRACT, txHash: tx });
    expect(r.status).toBe(200);
    expect(r.json.data).toMatchObject({ orderId: "1", merchant: MERCHANT });
    // idempotent
    expect((await call("POST", "/offers/link", { chainId: 1983, contractAddress: CONTRACT, txHash: tx })).status).toBe(200);
    const failed = chain.emit(151n, "OrderCancelled", { orderId: 1n, merchant: MERCHANT }, {}, { status: "0x0" });
    expect((await call("POST", "/offers/link", { chainId: 1983, contractAddress: CONTRACT, txHash: failed })).json.error.code).toBe("CHAIN_PROOF_FAILED");
    const foreign = chain.emit(152n, "OrderCreated", { orderId: 9n, merchant: MERCHANT, payoutRecipient: MERCHANT }, {
      offerHash: offer.offerHash, baseUnitPrice: 1n, minUnits: 1, maxUnits: 1, fundingDeadline: 1n, acceptanceDeadline: 2n, tiers: [],
    }, { address: "0x000000000000000000000000000000000000dead" });
    expect((await call("POST", "/offers/link", { chainId: 1983, contractAddress: CONTRACT, txHash: foreign })).json.error.code).toBe("CHAIN_PROOF_FAILED");
    expect((await call("POST", "/offers/link", { chainId: 1983, contractAddress: "0x000000000000000000000000000000000000dead", txHash: tx })).status).toBe(400);
    const detail = await call("GET", `/offers/1983/${CONTRACT}/1`);
    expect(detail.json.data.integrity).toBe("METADATA_MISSING");
  });
});

describe("indexer (INDEX-01, INDEX-02)", () => {
  const cfg = () => loadConfig(e);

  it("indexes, checkpoints after commit, is idempotent, reconciles and computes metrics", async () => {
    chain.createOrder(120n, 1n, offer.offerHash);
    chain.join(130n, 1n, BUYER, 3);
    chain.join(131n, 1n, MERCHANT, 1);
    const r1 = await runIndexer(e.DB, cfg(), chain);
    expect(r1).toMatchObject({ state: "OK", events: 3, fromBlock: 100, toBlock: 198 });
    expect(r1.subrequests).toBeLessThan(50);
    const cursor = await e.DB.prepare("SELECT * FROM indexer_cursors").first<any>();
    expect(cursor.last_scanned_block).toBe(198);
    expect(cursor.last_scanned_hash).toBe(chain.hashOf(198n));
    const snap = await e.DB.prepare("SELECT * FROM order_snapshots WHERE order_id='1'").first<any>();
    expect(snap).toMatchObject({ total_units: 4, consistent: 1, read_at_block: 198 });
    const metrics = await call("GET", "/metrics/public?chainId=1983");
    expect(metrics.json.data).toMatchObject({ orders_created: "1", units_funded: "4", distinct_contributing_addresses: "2", deposit_volume: "400000000" });
    expect(metrics.json.meta.isProductionTraction).toBe(false);

    // duplicate delivery: rewind the cursor and re-scan the same range
    await e.DB.prepare("UPDATE indexer_cursors SET last_scanned_block = 99, last_scanned_hash = NULL").run();
    await runIndexer(e.DB, cfg(), chain);
    const n = await e.DB.prepare("SELECT COUNT(*) AS n FROM chain_events").first<{ n: number }>();
    expect(n!.n).toBe(3);

    // nothing new: no-op OK
    const r3 = await runIndexer(e.DB, cfg(), chain);
    expect(r3).toMatchObject({ state: "OK", events: 0 });
    const list = await call("GET", "/offers?chainId=1983");
    expect(list.json.data).toHaveLength(1);
    expect(list.json.data[0]).toMatchObject({ orderId: "1", integrity: "METADATA_MISSING", snapshot: { totalUnits: 4, status: "OPEN" } });
  });

  it("respects confirmations: does not index unconfirmed head blocks", async () => {
    chain.createOrder(199n, 1n, offer.offerHash); // head=200, confirmations=2 -> safe=198
    const r = await runIndexer(e.DB, cfg(), chain);
    expect(r.events).toBe(0);
    chain.head = 201n;
    expect((await runIndexer(e.DB, cfg(), chain)).events).toBe(1);
  });

  it("detects a reorg at the checkpoint, rewinds, journals and re-indexes", async () => {
    chain.createOrder(150n, 1n, offer.offerHash);
    chain.join(190n, 1n, BUYER, 2);
    await runIndexer(e.DB, cfg(), chain);
    chain.blockSalt.set(198n, "reorged");
    chain.blockSalt.set(190n, "reorged");
    const r = await runIndexer(e.DB, cfg(), chain);
    expect(r.state).toBe("REORG_RECONCILIATION");
    const cur = await e.DB.prepare("SELECT last_scanned_block FROM indexer_cursors").first<{ last_scanned_block: number }>();
    expect(cur!.last_scanned_block).toBe(198 - REORG_ROLLBACK_BLOCKS);
    const j = await e.DB.prepare("SELECT kind FROM reconciliation_journal").first<{ kind: string }>();
    expect(j!.kind).toBe("REORG");
    const events = await e.DB.prepare("SELECT block_hash FROM chain_events WHERE event_name='OrderJoined'").all();
    expect(events.results).toHaveLength(0); // rolled back
    await runIndexer(e.DB, cfg(), chain);
    const again = await e.DB.prepare("SELECT block_hash FROM chain_events WHERE event_name='OrderJoined'").first<{ block_hash: string }>();
    expect(again!.block_hash).toBe(chain.hashOf(190n).toLowerCase());
  });

  it("never moves the cursor on RPC failure and reports RPC_UNAVAILABLE", async () => {
    chain.createOrder(150n, 1n, offer.offerHash);
    chain.failNext.push({ method: "eth_getLogs", error: new RpcError("eth_getLogs: HTTP 503", true, 503) });
    const r = await runIndexer(e.DB, cfg(), chain);
    expect(r.state).toBe("RPC_UNAVAILABLE");
    expect(await e.DB.prepare("SELECT * FROM indexer_cursors").first()).toBeNull();
    const st = await call("GET", "/indexer/status");
    expect(st.json.data.state).toBe("RPC_UNAVAILABLE");
  });

  it("halves the block range when the RPC rejects a large getLogs", async () => {
    chain.maxLogRange = 300n;
    chain.head = 3000n;
    chain.createOrder(150n, 1n, offer.offerHash);
    const r = await runIndexer(e.DB, cfg(), chain);
    expect(r.state).toBe("OK");
    expect(r.toBlock! - r.fromBlock! + 1).toBeLessThanOrEqual(300);
    expect(r.events).toBe(1);
  });

  it("bounds receipts per run and continues in the next run", async () => {
    chain.createOrder(101n, 1n, offer.offerHash);
    for (let i = 0; i < 8; i++) chain.join(110n + BigInt(i), 1n, BUYER, 1);
    const r1 = await runIndexer(e.DB, cfg(), chain);
    expect(r1.events).toBeLessThanOrEqual(5);
    const r2 = await runIndexer(e.DB, cfg(), chain);
    expect(r1.events + r2.events).toBe(9);
    expect((await e.DB.prepare("SELECT total_units FROM order_snapshots").first<any>()).total_units).toBe(8);
  });

  it("flags an inconsistency when events disagree with direct contract reads", async () => {
    chain.createOrder(120n, 1n, offer.offerHash);
    chain.join(121n, 1n, BUYER, 2);
    chain.orders.get(1n)!.totalUnits = 7; // contract says something different from the events
    const r = await runIndexer(e.DB, cfg(), chain);
    expect(r.state).toBe("INCONSISTENT");
    const snap = await e.DB.prepare("SELECT consistent, inconsistency FROM order_snapshots").first<any>();
    expect(snap.consistent).toBe(0);
    expect(snap.inconsistency).toMatch(/units events=2 chain=7/);
  });

  it("reports NOT_CONFIGURED when no contract is set", async () => {
    const r = await runIndexer(e.DB, loadConfig({ ...e, COTALLY_CONTRACT_ADDRESS: "" }), chain);
    expect(r.state).toBe("NOT_CONFIGURED");
  });
});

describe("receipts, discovery bounds and profiles", () => {
  it("receipt separates live chain read from indexed projection; RPC outage is explicit", async () => {
    chain.createOrder(120n, 1n, offer.offerHash);
    chain.join(121n, 1n, BUYER, 2);
    await runIndexer(e.DB, loadConfig(e), chain);
    const r = await call("GET", `/orders/1983/${CONTRACT}/1/receipt`);
    expect(r.json.data.live).toMatchObject({ totalUnits: 2, statusKey: "OPEN" });
    expect(r.json.data.indexed.events).toHaveLength(2);
    expect(r.json.data.disclaimer).toMatch(/not evidence/);
    chain.failNext.push({ method: "eth_call", error: new RpcError("down", true) }, { method: "eth_call", error: new RpcError("down", true) });
    const down = await call("GET", `/orders/1983/${CONTRACT}/1/receipt`);
    expect(down.json.data.live).toBeNull();
    expect(down.json.data.liveError).toBe("RPC_UNAVAILABLE");
    const unknown = await call("GET", `/orders/1983/${CONTRACT}/99/receipt`);
    expect(unknown.json.data.liveError).toBe("UNKNOWN_ORDER");
  });

  it("validates pagination, ids and cross-chain requests (CT-030 composite keys)", async () => {
    expect((await call("GET", "/offers?chainId=1983&limit=51")).status).toBe(400);
    expect((await call("GET", "/offers?chainId=1990")).status).toBe(400);
    expect((await call("GET", `/offers/1983/${CONTRACT}/0`)).status).toBe(400);
    expect((await call("GET", `/offers/1983/${CONTRACT}/1;DROP TABLE offers`)).status).toBe(400);
    expect((await call("GET", "/nope")).status).toBe(404);
  });

  it("signed merchant profile updates are bound to the wallet and labelled unverified", async () => {
    const wallet = merchantAcct.address.toLowerCase();
    // No profile yet: an ordinary empty answer, not a 404.
    const none = await call("GET", `/merchants/${wallet}`);
    expect(none.status).toBe(200);
    expect(none.json).toMatchObject({ data: null, error: null });
    expect((await call("POST", "/auth/challenge", { address: wallet, chainId: 1983, action: "merchant.profile.update", subject: otherAcct.address })).status).toBe(400);
    const ch = await challenge(wallet, "merchant.profile.update", wallet);
    const signature = await merchantAcct.signMessage({ message: ch.message });
    const profile = { displayName: "Ada's Workshops", bio: "Security training", website: "https://ada.example", contact: "" };
    // cannot update someone else's profile with my signature
    expect((await call("PUT", `/merchants/${otherAcct.address}`, { profile, chainId: 1983, nonce: ch.nonce, signature })).status).toBe(401);
    expect((await call("PUT", `/merchants/${wallet}`, { profile: { ...profile, website: "javascript:alert(1)" }, chainId: 1983, nonce: ch.nonce, signature })).status).toBe(400);
    expect((await call("PUT", `/merchants/${wallet}`, { profile, chainId: 1983, nonce: ch.nonce, signature })).status).toBe(200);
    const got = await call("GET", `/merchants/${wallet}`);
    expect(got.json.data).toMatchObject({ display_name: "Ada's Workshops", verification: "UNVERIFIED_SELF_DESCRIBED" });
  });

  it("feedback is validated and rate-limited per client", async () => {
    const headers = { "cf-connecting-ip": "203.0.113.9" };
    expect((await call("POST", "/feedback", { category: "bug", message: "hi" }, headers)).status).toBe(400);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await call("POST", "/feedback", { category: "merchant_interest", message: "I sell workshop seats" }, headers)).status);
    expect(statuses.slice(0, 4).every((s) => s === 201)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });
});
