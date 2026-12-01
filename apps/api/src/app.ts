import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { z } from "zod";
import {
  challengeRequestSchema,
  metadataSubmitSchema,
  linkOfferSchema,
  profileUpdateSchema,
  feedbackSchema,
  hexAddress,
  orderIdSchema,
  parseCanonical,
  offerMetadataSchema,
  hashCanonical,
  verifyOfferIntegrity,
  STATUS_KEYS,
  type ApiErrorCode,
} from "@cotally/shared";
import { decodeOrderLogs } from "@cotally/chain";
import type { Hex, Log } from "viem";
import { loadConfig, ConfigError, type Bindings, type Config } from "./env.js";
import { createRpc, type Rpc } from "./rpc.js";
import { issueChallenge, verifyAndConsume, sha256Hex } from "./auth.js";
import { readOrder } from "./orders.js";

export type AppDeps = { rpcFactory?: (cfg: Config) => Rpc; now?: () => Date };
type Vars = { cfg: Config; rpc: Rpc };
type Ctx = Context<{ Bindings: Bindings; Variables: Vars }>;

const RETRIABLE: ApiErrorCode[] = ["RATE_LIMITED", "RPC_UNAVAILABLE", "INDEXER_STALE", "INDEXER_UNAVAILABLE", "DATABASE_UNAVAILABLE", "INTERNAL"];
const STATUS: Partial<Record<ApiErrorCode, number>> = {
  BAD_REQUEST: 400, NOT_FOUND: 404, UNKNOWN_ORDER: 404, METADATA_MISSING: 404, RATE_LIMITED: 429, PAYLOAD_TOO_LARGE: 413,
  FORBIDDEN_ORIGIN: 403, AUTH_CHALLENGE_INVALID: 401, SIGNER_MISMATCH: 401, METADATA_HASH_MISMATCH: 422, METADATA_CONFLICT: 409,
  CHAIN_PROOF_FAILED: 422, RPC_UNAVAILABLE: 503, DATABASE_UNAVAILABLE: 503, INDEXER_UNAVAILABLE: 503, INTERNAL: 500,
};

function fail(c: Ctx, code: ApiErrorCode, message: string, meta?: Record<string, unknown>) {
  return c.json({ data: null, error: { code, message, retriable: RETRIABLE.includes(code) }, ...(meta ? { meta } : {}) }, (STATUS[code] ?? 400) as 400);
}
function ok<T>(c: Ctx, data: T, meta?: Record<string, unknown>, status = 200) {
  return c.json({ data, error: null, ...(meta ? { meta } : {}) }, status as 200);
}
function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): { ok: true; data: z.infer<T> } | { ok: false; message: string } {
  const r = schema.safeParse(value);
  if (r.success) return { ok: true, data: r.data };
  return { ok: false, message: r.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") };
}

export function createApp(deps: AppDeps = {}) {
  const now = deps.now ?? (() => new Date());
  const app = new Hono<{ Bindings: Bindings; Variables: Vars }>().basePath("/api/v1");

  app.use("*", secureHeaders());
  app.use("*", async (c, next) => {
    let cfg: Config;
    try {
      cfg = loadConfig(c.env);
    } catch (e) {
      return fail(c, "INTERNAL", e instanceof ConfigError ? e.message : "configuration error");
    }
    c.set("cfg", cfg);
    c.set("rpc", deps.rpcFactory ? deps.rpcFactory(cfg) : createRpc(cfg.rpcUrl, { retries: 1, timeoutMs: 6000 }));
    return next();
  });
  app.use("*", (c, next) =>
    cors({
      // Full origins may read and write. Read-only origins (e.g. a Pages preview) get CORS for GET requests and their
      // preflights only, so a browser on that origin cannot call write endpoints; writeGuard below also rejects them.
      origin: (origin) => {
        if (c.var.cfg.allowedOrigins.includes(origin)) return origin;
        const method = c.req.method === "OPTIONS" ? (c.req.header("access-control-request-method") ?? "").toUpperCase() : c.req.method;
        return c.var.cfg.readOnlyOrigins.includes(origin) && method === "GET" ? origin : null;
      },
      allowMethods: ["GET", "POST", "PUT", "OPTIONS"],
      allowHeaders: ["content-type"],
      maxAge: 600,
    })(c, next),
  );

  // Writes: require an allowed Origin (CSRF/abuse boundary — not a substitute for signature auth), cap body, rate-limit.
  const writeGuard = (limitPerWindow: number) => async (c: Ctx, next: () => Promise<void>) => {
    const origin = c.req.header("origin");
    if (!origin || !c.var.cfg.allowedOrigins.includes(origin)) return fail(c, "FORBIDDEN_ORIGIN", "Origin not allowed");
    const ip = c.req.header("cf-connecting-ip") ?? "local";
    const windowStart = Math.floor(now().getTime() / 60_000) * 60;
    const key = await sha256Hex(`${c.var.cfg.rateLimitSalt}|${ip}|${c.req.routePath}`);
    try {
      const row = await c.env.DB.prepare(
        `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
         ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 RETURNING count`,
      )
        .bind(key, windowStart)
        .first<{ count: number }>();
      if ((row?.count ?? 0) > limitPerWindow) return fail(c, "RATE_LIMITED", "Too many requests; retry in a minute");
    } catch {
      return fail(c, "DATABASE_UNAVAILABLE", "Database unavailable");
    }
    await next();
  };
  const limitBody = bodyLimit({ maxSize: 20 * 1024, onError: (c) => c.json({ data: null, error: { code: "PAYLOAD_TOO_LARGE", message: "Body too large", retriable: false } }, 413) });

  const checkChain = (c: Ctx, chainId: number, contract?: string) => {
    if (chainId !== c.var.cfg.chainId) return `this API serves chain ${c.var.cfg.chainId}, not ${chainId}`;
    if (contract && contract.toLowerCase() !== c.var.cfg.contractAddress) return "unknown contract for this chain";
    return null;
  };

  async function indexerFreshness(c: Ctx) {
    const cfg = c.var.cfg;
    const h = await c.env.DB.prepare("SELECT * FROM indexer_health WHERE chain_id = ?1 AND contract_address = ?2")
      .bind(cfg.chainId, cfg.contractAddress || "unconfigured")
      .first<Record<string, unknown>>();
    const cur = cfg.contractAddress
      ? await c.env.DB.prepare("SELECT last_scanned_block, last_success_at FROM indexer_cursors WHERE chain_id=?1 AND contract_address=?2")
          .bind(cfg.chainId, cfg.contractAddress)
          .first<{ last_scanned_block: number; last_success_at: string | null }>()
      : null;
    const lastSuccess = cur?.last_success_at ?? null;
    const ageSeconds = lastSuccess ? Math.floor((now().getTime() - new Date(lastSuccess).getTime()) / 1000) : null;
    return {
      configured: cfg.indexerEnabled,
      state: (h?.state as string | undefined) ?? (cfg.indexerEnabled ? "NEVER_RUN" : "NOT_CONFIGURED"),
      lastIndexedBlock: cur?.last_scanned_block ?? null,
      lastSuccessAt: lastSuccess,
      ageSeconds,
      stale: ageSeconds == null || ageSeconds > cfg.staleSeconds,
      headBlock: (h?.head_block as number | null) ?? null,
      lagBlocks: (h?.lag_blocks as number | null) ?? null,
      lastError: (h?.last_error as string | null) ?? null,
      confirmationsPolicy: cfg.confirmations,
      note: "Indexed data is a convenience projection. Financial state and claims are read directly from the contract.",
    };
  }

  app.get("/health", async (c) => {
    const cfg = c.var.cfg;
    let db: "ok" | "unavailable" = "ok";
    try {
      await c.env.DB.prepare("SELECT 1").first();
    } catch {
      db = "unavailable";
    }
    let rpc: { ok: boolean; chainId?: number; error?: string };
    try {
      const id = await c.var.rpc.chainId();
      rpc = id === cfg.chainId ? { ok: true, chainId: id } : { ok: false, chainId: id, error: "RPC chain ID does not match configuration" };
    } catch (e) {
      rpc = { ok: false, error: e instanceof Error ? e.message.slice(0, 120) : "unreachable" };
    }
    return ok(c, { environment: cfg.environment, chainId: cfg.chainId, contractAddress: cfg.contractAddress || null, database: db, rpc, time: now().toISOString() });
  });

  app.get("/indexer/status", async (c) => {
    try {
      return ok(c, await indexerFreshness(c));
    } catch {
      return fail(c, "DATABASE_UNAVAILABLE", "Indexer status unavailable");
    }
  });

  app.get("/offers", async (c) => {
    const q = parse(
      z.object({
        chainId: z.coerce.number().int(),
        limit: z.coerce.number().int().min(1).max(50).default(20),
        cursor: z.coerce.number().int().min(1).optional(),
        merchant: hexAddress.optional(),
      }),
      c.req.query(),
    );
    if (!q.ok) return fail(c, "BAD_REQUEST", q.message);
    const bad = checkChain(c, q.data.chainId);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    const cfg = c.var.cfg;
    if (!cfg.indexerEnabled) return ok(c, [], { nextCursor: null, indexer: await indexerFreshness(c) });
    const rows = await c.env.DB.prepare(
      `SELECT o.*, m.canonical_json, s.status AS snap_status, s.total_units AS snap_units, s.read_at_block AS snap_block, s.consistent AS snap_consistent
       FROM offers o LEFT JOIN offer_metadata m ON m.content_hash = o.offer_hash
       LEFT JOIN order_snapshots s ON s.chain_id = o.chain_id AND s.contract_address = o.contract_address AND s.order_id = o.order_id
       WHERE o.chain_id = ?1 AND o.contract_address = ?2 AND (?3 IS NULL OR o.order_id_num < ?3) AND (?4 IS NULL OR o.merchant_wallet = ?4)
       ORDER BY o.order_id_num DESC LIMIT ?5`,
    )
      .bind(cfg.chainId, cfg.contractAddress, q.data.cursor ?? null, q.data.merchant?.toLowerCase() ?? null, q.data.limit + 1)
      .all<Record<string, unknown>>();
    const results = rows.results.slice(0, q.data.limit).map((r) => {
      const integrity = verifyOfferIntegrity(r.canonical_json as string | null, r.offer_hash as Hex);
      return {
        chainId: r.chain_id,
        contractAddress: r.contract_address,
        orderId: r.order_id,
        merchant: r.merchant_wallet,
        offerHash: r.offer_hash,
        baseUnitPrice: r.base_unit_price,
        minUnits: r.min_units,
        maxUnits: r.max_units,
        fundingDeadline: r.funding_deadline,
        acceptanceDeadline: r.acceptance_deadline,
        tiers: JSON.parse(r.tiers_json as string),
        createdTxHash: r.created_tx_hash,
        createdBlock: r.created_block,
        integrity: integrity.status,
        title: integrity.status === "VERIFIED" ? integrity.metadata.title : null,
        productType: integrity.status === "VERIFIED" ? integrity.metadata.productType : null,
        snapshot: r.snap_status == null ? null : { status: STATUS_KEYS[r.snap_status as number], totalUnits: r.snap_units, atBlock: r.snap_block, consistent: r.snap_consistent === 1 },
      };
    });
    const more = rows.results.length > q.data.limit;
    return ok(c, results, { nextCursor: more ? Number(results[results.length - 1]!.orderId) : null, indexer: await indexerFreshness(c) });
  });

  app.get("/offers/:chainId/:contract/:orderId", async (c) => {
    const p = parse(z.object({ chainId: z.coerce.number().int(), contract: hexAddress, orderId: orderIdSchema }), c.req.param());
    if (!p.ok) return fail(c, "BAD_REQUEST", p.message);
    const bad = checkChain(c, p.data.chainId, p.data.contract);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    const row = await c.env.DB.prepare(
      "SELECT o.*, m.canonical_json FROM offers o LEFT JOIN offer_metadata m ON m.content_hash = o.offer_hash WHERE o.chain_id=?1 AND o.contract_address=?2 AND o.order_id=?3",
    )
      .bind(p.data.chainId, p.data.contract.toLowerCase(), p.data.orderId)
      .first<Record<string, unknown>>();
    if (!row) return fail(c, "UNKNOWN_ORDER", "Order not indexed yet. Read it directly from the contract.", { indexer: await indexerFreshness(c) });
    const integrity = verifyOfferIntegrity(row.canonical_json as string | null, row.offer_hash as Hex);
    return ok(
      c,
      {
        orderId: row.order_id,
        offerHash: row.offer_hash,
        merchant: row.merchant_wallet,
        createdTxHash: row.created_tx_hash,
        createdBlock: row.created_block,
        linkSource: row.source,
        // Exact committed bytes, so clients can recompute the hash themselves.
        canonicalJson: integrity.status === "METADATA_MISSING" ? null : row.canonical_json,
        integrity: integrity.status,
      },
      { indexer: await indexerFreshness(c), authority: "On-chain terms are authoritative; metadata is verified only by hash." },
    );
  });

  app.get("/metadata/:hash", async (c) => {
    const p = parse(z.object({ hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/) }), c.req.param());
    if (!p.ok) return fail(c, "BAD_REQUEST", p.message);
    const row = await c.env.DB.prepare("SELECT canonical_json, created_at FROM offer_metadata WHERE content_hash = ?1").bind(p.data.hash.toLowerCase()).first<{ canonical_json: string; created_at: string }>();
    if (!row) return fail(c, "METADATA_MISSING", "No metadata stored for this hash");
    // Defence in depth: never serve bytes whose hash differs from the key.
    if (hashCanonical(row.canonical_json).toLowerCase() !== p.data.hash.toLowerCase()) return fail(c, "METADATA_HASH_MISMATCH", "Stored metadata failed integrity check");
    return ok(c, { canonicalJson: row.canonical_json, storedAt: row.created_at });
  });

  app.post("/auth/challenge", writeGuard(20), limitBody, async (c) => {
    const body = parse(challengeRequestSchema, await c.req.json().catch(() => null));
    if (!body.ok) return fail(c, "BAD_REQUEST", body.message);
    const bad = checkChain(c, body.data.chainId);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    if (body.data.action === "merchant.profile.update" && body.data.subject.toLowerCase() !== body.data.address.toLowerCase()) {
      return fail(c, "BAD_REQUEST", "profile subject must be the signing wallet");
    }
    const ch = await issueChallenge(c.env.DB, { ...body.data, origin: c.req.header("origin")!, now: now() });
    return ok(c, ch, undefined, 201);
  });

  app.post("/offers/metadata", writeGuard(10), limitBody, async (c) => {
    const body = parse(metadataSubmitSchema, await c.req.json().catch(() => null));
    if (!body.ok) return fail(c, "BAD_REQUEST", body.message);
    const b = body.data;
    const bad = checkChain(c, b.chainId);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    // Validate content BEFORE consuming the nonce so a malformed body does not burn a signature.
    let canonicalOk = true;
    try {
      offerMetadataSchema.parse(parseCanonical(b.canonicalJson));
    } catch (e) {
      canonicalOk = false;
      return fail(c, "BAD_REQUEST", `metadata invalid: ${e instanceof Error ? e.message.slice(0, 200) : "invalid"}`);
    }
    if (canonicalOk && hashCanonical(b.canonicalJson).toLowerCase() !== b.offerHash.toLowerCase()) {
      return fail(c, "METADATA_HASH_MISMATCH", "offerHash does not equal keccak256(canonicalJson)");
    }
    const v = await verifyAndConsume(c.env.DB, {
      nonce: b.nonce, signature: b.signature as Hex, address: b.address, chainId: b.chainId,
      action: "offer.metadata.submit", subject: b.offerHash, origin: c.req.header("origin")!, now: now(),
    });
    if (!v.ok) return fail(c, v.code, v.reason);
    const hash = b.offerHash.toLowerCase();
    const res = await c.env.DB.prepare("INSERT OR IGNORE INTO offer_metadata (content_hash, canonical_json, submitted_by, created_at) VALUES (?1, ?2, ?3, ?4)")
      .bind(hash, b.canonicalJson, v.wallet, now().toISOString())
      .run();
    // Content-addressed: an existing row for this hash necessarily holds identical bytes.
    return ok(c, { offerHash: hash, stored: res.meta.changes === 1 ? "created" : "already_present" }, undefined, res.meta.changes === 1 ? 201 : 200);
  });

  app.post("/offers/link", writeGuard(30), limitBody, async (c) => {
    const body = parse(linkOfferSchema, await c.req.json().catch(() => null));
    if (!body.ok) return fail(c, "BAD_REQUEST", body.message);
    const bad = checkChain(c, body.data.chainId, body.data.contractAddress);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    const cfg = c.var.cfg;
    let receipt;
    try {
      receipt = await c.var.rpc.getReceipt(body.data.txHash);
    } catch {
      return fail(c, "RPC_UNAVAILABLE", "Could not read the transaction receipt from QIE RPC");
    }
    if (!receipt) return fail(c, "CHAIN_PROOF_FAILED", "Transaction receipt not found (not mined yet?)");
    if (receipt.status !== "0x1") return fail(c, "CHAIN_PROOF_FAILED", "Transaction reverted; no order was created");
    const logs = receipt.logs.map((l) => ({ ...l, blockNumber: BigInt(l.blockNumber), logIndex: Number(BigInt(l.logIndex)), transactionIndex: 0, removed: false }) as unknown as Log);
    const ev = decodeOrderLogs(logs, cfg.contractAddress as `0x${string}`).find((e) => e.eventName === "OrderCreated");
    if (!ev) return fail(c, "CHAIN_PROOF_FAILED", "No OrderCreated event from the configured contract in this transaction");
    const a = ev.args;
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO offers (chain_id, contract_address, order_id, order_id_num, offer_hash, merchant_wallet, payout_recipient, base_unit_price, min_units, max_units,
         funding_deadline, acceptance_deadline, tiers_json, created_tx_hash, created_block, source, indexed_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, 'receipt', ?16)`,
    )
      .bind(
        cfg.chainId, cfg.contractAddress, String(a.orderId), Number(a.orderId), String(a.offerHash).toLowerCase(), String(a.merchant).toLowerCase(),
        String(a.payoutRecipient).toLowerCase(), String(a.baseUnitPrice), Number(a.minUnits), Number(a.maxUnits), Number(a.fundingDeadline),
        Number(a.acceptanceDeadline), JSON.stringify((a.tiers as { thresholdUnits: number; pricePerUnit: bigint }[]).map((t) => ({ thresholdUnits: t.thresholdUnits, pricePerUnit: t.pricePerUnit.toString() }))),
        ev.transactionHash.toLowerCase(), Number(ev.blockNumber), now().toISOString(),
      )
      .run();
    return ok(c, { orderId: String(a.orderId), offerHash: String(a.offerHash).toLowerCase(), merchant: String(a.merchant).toLowerCase(), proof: "receipt" });
  });

  app.get("/orders/:chainId/:contract/:orderId/activity", async (c) => {
    const p = parse(z.object({ chainId: z.coerce.number().int(), contract: hexAddress, orderId: orderIdSchema }), c.req.param());
    if (!p.ok) return fail(c, "BAD_REQUEST", p.message);
    const bad = checkChain(c, p.data.chainId, p.data.contract);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    const rows = await c.env.DB.prepare(
      "SELECT block_number, tx_hash, log_index, event_name, actor, amount, units FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND order_id=?3 ORDER BY block_number, log_index LIMIT 500",
    )
      .bind(p.data.chainId, p.data.contract.toLowerCase(), p.data.orderId)
      .all();
    return ok(c, rows.results, { indexer: await indexerFreshness(c) });
  });

  app.get("/orders/:chainId/:contract/:orderId/receipt", async (c) => {
    const p = parse(z.object({ chainId: z.coerce.number().int(), contract: hexAddress, orderId: orderIdSchema }), c.req.param());
    if (!p.ok) return fail(c, "BAD_REQUEST", p.message);
    const bad = checkChain(c, p.data.chainId, p.data.contract);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    const contract = p.data.contract.toLowerCase();
    let live: Awaited<ReturnType<typeof readOrder>> | null = null;
    let liveError: string | null = null;
    try {
      live = await readOrder(c.var.rpc, contract, BigInt(p.data.orderId));
    } catch (e) {
      liveError = e instanceof Error && /OrderNotFound/.test(e.message) ? "UNKNOWN_ORDER" : "RPC_UNAVAILABLE";
    }
    let indexed: unknown = null;
    try {
      const events = await c.env.DB.prepare(
        "SELECT block_number, tx_hash, log_index, event_name, actor, amount, units FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND order_id=?3 ORDER BY block_number, log_index LIMIT 500",
      )
        .bind(p.data.chainId, contract, p.data.orderId)
        .all();
      const offer = await c.env.DB.prepare("SELECT offer_hash, created_tx_hash, created_block, source FROM offers WHERE chain_id=?1 AND contract_address=?2 AND order_id=?3")
        .bind(p.data.chainId, contract, p.data.orderId)
        .first();
      indexed = { offer, events: events.results, freshness: await indexerFreshness(c) };
    } catch {
      indexed = { error: "DATABASE_UNAVAILABLE" };
    }
    return ok(c, {
      chainId: p.data.chainId,
      contractAddress: contract,
      orderId: p.data.orderId,
      live: live ? { ...live, statusKey: STATUS_KEYS[live.status] } : null,
      liveError,
      indexed,
      disclaimer: "Accepted means financially accepted on-chain. It is not evidence that any product or service was delivered.",
    });
  });

  app.get("/wallets/:wallet/orders", async (c) => {
    const p = parse(z.object({ wallet: hexAddress }), c.req.param());
    const q = parse(z.object({ chainId: z.coerce.number().int() }), c.req.query());
    if (!p.ok || !q.ok) return fail(c, "BAD_REQUEST", !p.ok ? p.message : (q as { message: string }).message);
    const bad = checkChain(c, q.data.chainId);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    const cfg = c.var.cfg;
    const w = p.data.wallet.toLowerCase();
    const rows = await c.env.DB.prepare(
      `SELECT DISTINCT order_id, event_name FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND actor=?3 AND event_name IN ('OrderJoined','OrderCreated') ORDER BY CAST(order_id AS INTEGER) DESC LIMIT 200`,
    )
      .bind(cfg.chainId, cfg.contractAddress, w)
      .all<{ order_id: string; event_name: string }>();
    const uniq = (name: string) => [...new Set(rows.results.filter((r) => r.event_name === name).map((r) => r.order_id))];
    return ok(c, { asBuyer: uniq("OrderJoined"), asMerchant: uniq("OrderCreated") }, { indexer: await indexerFreshness(c) });
  });

  app.get("/metrics/public", async (c) => {
    const q = parse(z.object({ chainId: z.coerce.number().int() }), c.req.query());
    if (!q.ok) return fail(c, "BAD_REQUEST", q.message);
    const bad = checkChain(c, q.data.chainId);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    const cfg = c.var.cfg;
    const rows = await c.env.DB.prepare("SELECT metric, value, computed_at, as_of_block FROM public_metrics WHERE chain_id=?1 AND contract_address=?2")
      .bind(cfg.chainId, cfg.contractAddress)
      .all<{ metric: string; value: string; computed_at: string; as_of_block: number }>();
    const metrics = Object.fromEntries(rows.results.map((r) => [r.metric, r.value]));
    return ok(c, metrics, {
      network: cfg.chainId === 1990 ? "mainnet" : "testnet",
      isProductionTraction: cfg.chainId === 1990,
      computedAt: rows.results[0]?.computed_at ?? null,
      asOfBlock: rows.results[0]?.as_of_block ?? null,
      methodology: "Counts and sums of indexed CotallyOrders events. Addresses are pseudonymous wallets, not verified people. Accepted orders do not prove delivery. Testnet activity is not production traction.",
      indexer: await indexerFreshness(c),
    });
  });

  app.get("/merchants/:wallet", async (c) => {
    const p = parse(z.object({ wallet: hexAddress }), c.req.param());
    if (!p.ok) return fail(c, "BAD_REQUEST", p.message);
    const row = await c.env.DB.prepare("SELECT display_name, bio, website, contact, version, updated_at FROM merchant_profiles WHERE wallet = ?1").bind(p.data.wallet.toLowerCase()).first();
    // Most merchants have no profile; that is an ordinary answer, not an error (a 404 is logged as a console error).
    if (!row) return ok(c, null);
    return ok(c, { wallet: p.data.wallet.toLowerCase(), ...row, verification: "UNVERIFIED_SELF_DESCRIBED" });
  });

  app.put("/merchants/:wallet", writeGuard(10), limitBody, async (c) => {
    const p = parse(z.object({ wallet: hexAddress }), c.req.param());
    if (!p.ok) return fail(c, "BAD_REQUEST", p.message);
    const body = parse(profileUpdateSchema, await c.req.json().catch(() => null));
    if (!body.ok) return fail(c, "BAD_REQUEST", body.message);
    const bad = checkChain(c, body.data.chainId);
    if (bad) return fail(c, "BAD_REQUEST", bad);
    const wallet = p.data.wallet.toLowerCase();
    const v = await verifyAndConsume(c.env.DB, {
      nonce: body.data.nonce, signature: body.data.signature as Hex, address: wallet, chainId: body.data.chainId,
      action: "merchant.profile.update", subject: wallet, origin: c.req.header("origin")!, now: now(),
    });
    if (!v.ok) return fail(c, v.code, v.reason);
    const pr = body.data.profile;
    await c.env.DB.prepare(
      `INSERT INTO merchant_profiles (wallet, display_name, bio, website, contact, version, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6)
       ON CONFLICT (wallet) DO UPDATE SET display_name=?2, bio=?3, website=?4, contact=?5, version=merchant_profiles.version+1, updated_at=?6`,
    )
      .bind(wallet, pr.displayName, pr.bio, pr.website, pr.contact, now().toISOString())
      .run();
    return ok(c, { wallet, updated: true });
  });

  app.post("/feedback", writeGuard(5), limitBody, async (c) => {
    const body = parse(feedbackSchema, await c.req.json().catch(() => null));
    if (!body.ok) return fail(c, "BAD_REQUEST", body.message);
    const f = body.data;
    await c.env.DB.prepare("INSERT INTO feedback (category, message, chain_id, order_id, contact, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
      .bind(f.category, f.message, f.chainId ?? null, f.orderId ?? null, f.contact ?? null, now().toISOString())
      .run();
    return ok(c, { received: true }, undefined, 201);
  });

  app.notFound((c) => fail(c as Ctx, "NOT_FOUND", "Route not found"));
  app.onError((err, c) => {
    console.error(JSON.stringify({ level: "error", msg: err.message.slice(0, 200), path: c.req.path }));
    return fail(c as Ctx, "INTERNAL", "Unexpected error");
  });
  return app;
}
