import { decodeOrderLogs, jsonSafe, type DecodedOrderEvent } from "@cotally/chain";
import type { Log } from "viem";
import type { Config } from "./env.js";
import { RpcError, type Rpc, type RpcLog } from "./rpc.js";
import { readOrder } from "./orders.js";

export const REORG_ROLLBACK_BLOCKS = 64;
export const MAX_RECONCILE_ORDERS = 5;

export type IndexerResult = {
  state: "OK" | "DEGRADED" | "RPC_UNAVAILABLE" | "REORG_RECONCILIATION" | "NOT_CONFIGURED" | "INCONSISTENT";
  fromBlock?: number;
  toBlock?: number;
  events: number;
  headBlock?: number;
  safeBlock?: number;
  subrequests: number;
  error?: string;
};

const nowIso = () => new Date().toISOString();

function toViemLog(l: RpcLog): Log {
  return {
    address: l.address as `0x${string}`,
    topics: l.topics as Log["topics"],
    data: l.data as `0x${string}`,
    blockNumber: BigInt(l.blockNumber),
    blockHash: l.blockHash as `0x${string}`,
    transactionHash: l.transactionHash as `0x${string}`,
    logIndex: Number(BigInt(l.logIndex)),
    transactionIndex: 0,
    removed: Boolean(l.removed),
  } as Log;
}

async function writeHealth(db: D1Database, cfg: Config, r: IndexerResult, ms: number) {
  await db
    .prepare(
      `INSERT INTO indexer_health (chain_id, contract_address, state, head_block, safe_block, lag_blocks, last_run_at, last_error, last_run_events, last_run_ms, consecutive_failures)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, CASE WHEN ?3 = 'OK' THEN 0 ELSE 1 END)
       ON CONFLICT (chain_id, contract_address) DO UPDATE SET state = ?3, head_block = COALESCE(?4, head_block), safe_block = COALESCE(?5, safe_block),
         lag_blocks = ?6, last_run_at = ?7, last_error = ?8, last_run_events = ?9, last_run_ms = ?10,
         consecutive_failures = CASE WHEN ?3 = 'OK' THEN 0 ELSE indexer_health.consecutive_failures + 1 END`,
    )
    .bind(
      cfg.chainId,
      cfg.contractAddress || "unconfigured",
      r.state,
      r.headBlock ?? null,
      r.safeBlock ?? null,
      r.headBlock != null && r.toBlock != null ? r.headBlock - r.toBlock : null,
      nowIso(),
      r.error ?? null,
      r.events,
      ms,
    )
    .run();
}

function eventRow(cfg: Config, e: DecodedOrderEvent) {
  const a = e.args;
  const orderId = a.orderId != null ? String(a.orderId) : null;
  let actor: string | null = null;
  let amount: string | null = null;
  let units: number | null = null;
  switch (e.eventName) {
    case "OrderCreated":
      actor = String(a.merchant).toLowerCase();
      break;
    case "OrderJoined":
      actor = String(a.buyer).toLowerCase();
      amount = String(a.amount);
      units = Number(a.units);
      break;
    case "OrderAccepted":
      actor = String(a.merchant).toLowerCase();
      amount = String(a.merchantEntitlement);
      units = Number(a.totalUnits);
      break;
    case "MerchantProceedsClaimed":
      actor = String(a.payoutRecipient).toLowerCase();
      amount = String(a.amount);
      break;
    case "RebateClaimed":
    case "RefundClaimed":
      actor = String(a.buyer).toLowerCase();
      amount = String(a.amount);
      break;
    case "OrderCancelled":
      actor = String(a.merchant).toLowerCase();
      break;
  }
  return { orderId, actor, amount, units, payload: JSON.stringify(jsonSafe(a)) };
}

/**
 * One bounded indexing step. Persists events and the cursor in a single D1 batch (transaction) only after
 * every receipt in the range was confirmed successful and in the same block. Never moves the cursor on error.
 */
export async function runIndexer(db: D1Database, cfg: Config, rpc: Rpc): Promise<IndexerResult> {
  const started = Date.now();
  const finish = async (r: IndexerResult) => {
    await writeHealth(db, cfg, r, Date.now() - started);
    return r;
  };
  if (!cfg.indexerEnabled) return finish({ state: "NOT_CONFIGURED", events: 0, subrequests: 0, error: "COTALLY_CONTRACT_ADDRESS is not set" });

  const contract = cfg.contractAddress;
  try {
    const head = await rpc.blockNumber();
    const safe = head - BigInt(cfg.confirmations);
    const cursor = await db
      .prepare("SELECT last_scanned_block, last_scanned_hash FROM indexer_cursors WHERE chain_id = ?1 AND contract_address = ?2")
      .bind(cfg.chainId, contract)
      .first<{ last_scanned_block: number; last_scanned_hash: string | null }>();
    const startBlock = BigInt(Math.max(cfg.deploymentBlock - 1, 0));
    const last = cursor ? BigInt(cursor.last_scanned_block) : startBlock;

    // Reorg detection: the block we last committed must still have the same hash.
    if (cursor?.last_scanned_hash) {
      const b = await rpc.getBlock(last);
      if (!b || b.hash.toLowerCase() !== cursor.last_scanned_hash.toLowerCase()) {
        const rewind = last - BigInt(REORG_ROLLBACK_BLOCKS) > startBlock ? last - BigInt(REORG_ROLLBACK_BLOCKS) : startBlock;
        const rb = Number(rewind);
        await db.batch([
          db.prepare("DELETE FROM chain_events WHERE chain_id = ?1 AND contract_address = ?2 AND block_number > ?3").bind(cfg.chainId, contract, rb),
          db.prepare("DELETE FROM offers WHERE chain_id = ?1 AND contract_address = ?2 AND created_block > ?3").bind(cfg.chainId, contract, rb),
          db.prepare("UPDATE indexer_cursors SET last_scanned_block = ?3, last_scanned_hash = NULL WHERE chain_id = ?1 AND contract_address = ?2").bind(cfg.chainId, contract, rb),
          db
            .prepare("INSERT INTO reconciliation_journal (chain_id, contract_address, kind, from_block, detail, created_at) VALUES (?1, ?2, 'REORG', ?3, ?4, ?5)")
            .bind(cfg.chainId, contract, rb, `block ${last} hash changed from ${cursor.last_scanned_hash} to ${b?.hash ?? "missing"}; rewound to ${rb}`, nowIso()),
        ]);
        return finish({ state: "REORG_RECONCILIATION", events: 0, headBlock: Number(head), safeBlock: Number(safe), subrequests: rpc.subrequests, error: "reorg detected; rewound" });
      }
    }

    const from = last + 1n;
    if (from > safe) {
      return finish({ state: "OK", events: 0, headBlock: Number(head), safeBlock: Number(safe), toBlock: Number(last), subrequests: rpc.subrequests });
    }
    let to = safe < from + BigInt(cfg.batchSize) - 1n ? safe : from + BigInt(cfg.batchSize) - 1n;

    // Fetch logs; on "too many results"/range errors halve the window (bounded attempts).
    let raw: RpcLog[] | null = null;
    for (let attempt = 0; attempt < 4 && raw === null; attempt++) {
      try {
        raw = await rpc.getLogs(contract, from, to);
      } catch (e) {
        if (e instanceof RpcError && !e.transient && to > from) {
          to = from + (to - from) / 2n;
          continue;
        }
        throw e;
      }
    }
    if (raw === null) throw new RpcError("eth_getLogs: range could not be reduced enough", true);

    const decoded = decodeOrderLogs(raw.filter((l) => !l.removed).map(toViemLog), contract as `0x${string}`).sort((a, b) =>
      a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1,
    );

    // Receipt budget: include whole blocks only while the unique-tx count fits.
    const txOrder: string[] = [];
    const txBlock = new Map<string, bigint>();
    for (const e of decoded) if (!txBlock.has(e.transactionHash)) { txBlock.set(e.transactionHash, e.blockNumber); txOrder.push(e.transactionHash); }
    if (txOrder.length > cfg.maxReceipts) {
      const cutBlock = txBlock.get(txOrder[cfg.maxReceipts]!)!;
      const firstBlock = decoded[0]!.blockNumber;
      to = cutBlock > firstBlock ? cutBlock - 1n : firstBlock; // a single over-budget block is processed alone
    }
    const inRange = decoded.filter((e) => e.blockNumber <= to);
    const txs = [...new Set(inRange.map((e) => e.transactionHash))];
    if (txs.length > cfg.maxReceipts + 15) throw new RpcError(`block ${to} has ${txs.length} transactions; exceeds per-run receipt budget`, false);

    for (const h of txs) {
      const r = await rpc.getReceipt(h);
      const ev = inRange.find((e) => e.transactionHash === h)!;
      if (!r) throw new RpcError(`receipt ${h} not available yet`, true);
      if (r.blockHash.toLowerCase() !== ev.blockHash.toLowerCase()) {
        return finish({ state: "DEGRADED", events: 0, headBlock: Number(head), safeBlock: Number(safe), subrequests: rpc.subrequests, error: `receipt block mismatch for ${h}; possible reorg, retrying next run` });
      }
      if (r.status !== "0x1") {
        await db
          .prepare("INSERT INTO reconciliation_journal (chain_id, contract_address, kind, from_block, detail, created_at) VALUES (?1, ?2, 'RECEIPT_FAILED', ?3, ?4, ?5)")
          .bind(cfg.chainId, contract, Number(ev.blockNumber), `logs reported for failed tx ${h}; ignored`, nowIso())
          .run();
        for (let i = inRange.length - 1; i >= 0; i--) if (inRange[i]!.transactionHash === h) inRange.splice(i, 1);
      }
    }

    const toBlock = await rpc.getBlock(to);
    if (!toBlock) throw new RpcError(`block ${to} not available`, true);

    const ts = nowIso();
    const stmts: D1PreparedStatement[] = [];
    for (const e of inRange) {
      const row = eventRow(cfg, e);
      stmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO chain_events (chain_id, contract_address, block_number, block_hash, tx_hash, log_index, event_name, order_id, actor, amount, units, payload_json, indexed_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`,
          )
          .bind(cfg.chainId, contract, Number(e.blockNumber), e.blockHash.toLowerCase(), e.transactionHash.toLowerCase(), e.logIndex, e.eventName, row.orderId, row.actor, row.amount, row.units, row.payload, ts),
      );
      if (e.eventName === "OrderCreated") {
        const a = e.args;
        stmts.push(
          db
            .prepare(
              `INSERT OR IGNORE INTO offers (chain_id, contract_address, order_id, order_id_num, offer_hash, merchant_wallet, payout_recipient, base_unit_price, min_units, max_units,
                 funding_deadline, acceptance_deadline, tiers_json, created_tx_hash, created_block, source, indexed_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, 'indexer', ?16)`,
            )
            .bind(
              cfg.chainId, contract, String(a.orderId), Number(a.orderId), String(a.offerHash).toLowerCase(), String(a.merchant).toLowerCase(),
              String(a.payoutRecipient).toLowerCase(), String(a.baseUnitPrice), Number(a.minUnits), Number(a.maxUnits), Number(a.fundingDeadline),
              Number(a.acceptanceDeadline), JSON.stringify(jsonSafe(a.tiers)), e.transactionHash.toLowerCase(), Number(e.blockNumber), ts,
            ),
        );
      }
    }
    stmts.push(
      db
        .prepare(
          `INSERT INTO indexer_cursors (chain_id, contract_address, last_scanned_block, last_scanned_hash, last_success_at) VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT (chain_id, contract_address) DO UPDATE SET last_scanned_block = ?3, last_scanned_hash = ?4, last_success_at = ?5`,
        )
        .bind(cfg.chainId, contract, Number(to), toBlock.hash.toLowerCase(), ts),
    );
    await db.batch(stmts); // atomic: events + cursor commit together

    // Reconcile touched orders against direct contract reads at the committed block.
    let state: IndexerResult["state"] = "OK";
    const touched = [...new Set(inRange.map((e) => String(e.args.orderId)))].slice(0, MAX_RECONCILE_ORDERS);
    for (const id of touched) {
      const live = await readOrder(rpc, contract, BigInt(id), to);
      const agg = await db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN event_name='OrderJoined' THEN units END),0) AS units,
                  COALESCE(SUM(CASE WHEN event_name IN ('MerchantProceedsClaimed','RebateClaimed','RefundClaimed') THEN CAST(amount AS INTEGER) END),0) AS withdrawn
           FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND order_id=?3`,
        )
        .bind(cfg.chainId, contract, id)
        .first<{ units: number; withdrawn: number }>();
      const issues: string[] = [];
      if (agg && agg.units !== live.totalUnits) issues.push(`units events=${agg.units} chain=${live.totalUnits}`);
      if (agg && BigInt(agg.withdrawn) !== BigInt(live.totalWithdrawn) && BigInt(live.totalWithdrawn) < 2n ** 53n) issues.push(`withdrawn events=${agg.withdrawn} chain=${live.totalWithdrawn}`);
      if (issues.length) state = "INCONSISTENT";
      await db.batch([
        db
          .prepare(
            `INSERT INTO order_snapshots (chain_id, contract_address, order_id, status, total_units, total_deposits, clearing_price, merchant_entitlement, total_withdrawn, merchant_claimed, read_at_block, read_at, consistent, inconsistency)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
             ON CONFLICT (chain_id, contract_address, order_id) DO UPDATE SET status=?4, total_units=?5, total_deposits=?6, clearing_price=?7, merchant_entitlement=?8,
               total_withdrawn=?9, merchant_claimed=?10, read_at_block=?11, read_at=?12, consistent=?13, inconsistency=?14`,
          )
          .bind(cfg.chainId, contract, id, live.status, live.totalUnits, live.totalDeposits, live.clearingPrice, live.merchantEntitlement, live.totalWithdrawn, live.merchantClaimed ? 1 : 0, Number(to), ts, issues.length ? 0 : 1, issues.join("; ") || null),
        ...(issues.length
          ? [db.prepare("INSERT INTO reconciliation_journal (chain_id, contract_address, kind, from_block, detail, created_at) VALUES (?1, ?2, 'INCONSISTENT_SNAPSHOT', ?3, ?4, ?5)").bind(cfg.chainId, contract, Number(to), `order ${id}: ${issues.join("; ")}`, ts)]
          : []),
      ]);
    }
    if (inRange.length) await recomputeMetrics(db, cfg.chainId, contract, Number(to));
    return finish({ state, events: inRange.length, fromBlock: Number(from), toBlock: Number(to), headBlock: Number(head), safeBlock: Number(safe), subrequests: rpc.subrequests });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown error";
    return finish({ state: e instanceof RpcError && e.transient ? "RPC_UNAVAILABLE" : "DEGRADED", events: 0, subrequests: rpc.subrequests, error: msg.slice(0, 300) });
  }
}

/** Aggregate verifiable metrics from indexed events. Wallet counts are addresses, not people. */
export async function recomputeMetrics(db: D1Database, chainId: number, contract: string, asOfBlock: number) {
  const q = (sql: string) => db.prepare(sql).bind(chainId, contract);
  const res = await db.batch([
    q("SELECT COUNT(*) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='OrderCreated'"),
    q("SELECT COUNT(DISTINCT order_id) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='OrderJoined'"),
    q("SELECT COUNT(*) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='OrderAccepted'"),
    q("SELECT COUNT(*) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='OrderCancelled'"),
    q("SELECT COALESCE(SUM(units),0) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='OrderJoined'"),
    q("SELECT COALESCE(SUM(CAST(amount AS INTEGER)),0) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='OrderJoined'"),
    q("SELECT COALESCE(SUM(CAST(amount AS INTEGER)),0) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='MerchantProceedsClaimed'"),
    q("SELECT COALESCE(SUM(CAST(amount AS INTEGER)),0) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='RebateClaimed'"),
    q("SELECT COALESCE(SUM(CAST(amount AS INTEGER)),0) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='RefundClaimed'"),
    q("SELECT COUNT(DISTINCT actor) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='OrderJoined'"),
    q("SELECT COUNT(DISTINCT order_id) AS v FROM chain_events WHERE chain_id=?1 AND contract_address=?2 AND event_name='RefundClaimed'"),
  ]);
  const names = [
    "orders_created", "orders_funded", "orders_accepted", "orders_cancelled", "units_funded", "deposit_volume",
    "merchant_proceeds_withdrawn", "rebates_withdrawn", "refunds_withdrawn", "distinct_contributing_addresses", "orders_with_refunds",
  ];
  const ts = new Date().toISOString();
  await db.batch(
    names.map((m, i) =>
      db
        .prepare(
          `INSERT INTO public_metrics (chain_id, contract_address, metric, value, computed_at, as_of_block) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
           ON CONFLICT (chain_id, contract_address, metric) DO UPDATE SET value=?4, computed_at=?5, as_of_block=?6`,
        )
        .bind(chainId, contract, m, String((res[i]!.results[0] as { v: number | string }).v), ts, asOfBlock),
    ),
  );
}
