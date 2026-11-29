/**
 * Independent reference model of CotallyOrders accounting, written from the contract specification (docs/architecture/CONTRACT.md) and
 * deliberately NOT sharing code with the contract or the frontend. Used for differential fuzzing.
 */
import { Status, type Tier } from "./helpers.js";

export type ModelOrder = {
  merchant: string;
  base: bigint;
  min: number;
  max: number;
  fundingDeadline: bigint;
  acceptanceDeadline: bigint;
  tiers: Tier[];
  totalUnits: number;
  totalDeposits: bigint;
  accepted: boolean;
  cancelled: boolean;
  clearing: bigint;
  merchantClaimed: boolean;
  withdrawn: bigint;
  positions: Map<string, { units: number; deposited: bigint; rebateClaimed: boolean; refundClaimed: boolean }>;
};

export type Outcome = { ok: true; paid?: { to: "payout" | string; amount: bigint } } | { ok: false; error: string };

export class OrderModel {
  orders: ModelOrder[] = [];

  get liabilities(): bigint {
    let sum = 0n;
    for (const o of this.orders) sum += o.totalDeposits - o.withdrawn;
    return sum;
  }

  price(o: ModelOrder, units: number): bigint {
    let p = o.base;
    for (const t of o.tiers) {
      if (units >= t.thresholdUnits) p = t.pricePerUnit;
      else break;
    }
    return p;
  }

  status(o: ModelOrder, now: bigint): Status {
    if (o.cancelled) return Status.CANCELLED;
    if (o.accepted) return Status.ACCEPTED;
    const closed = now >= o.fundingDeadline || o.totalUnits === o.max;
    if (!closed) return Status.OPEN;
    if (o.totalUnits < o.min) return Status.FAILED_MINIMUM;
    return now < o.acceptanceDeadline ? Status.AWAITING_ACCEPTANCE : Status.FAILED_ACCEPTANCE;
  }

  create(o: Omit<ModelOrder, "totalUnits" | "totalDeposits" | "accepted" | "cancelled" | "clearing" | "merchantClaimed" | "withdrawn" | "positions">) {
    this.orders.push({ ...o, totalUnits: 0, totalDeposits: 0n, accepted: false, cancelled: false, clearing: 0n, merchantClaimed: false, withdrawn: 0n, positions: new Map() });
    return this.orders.length; // 1-based id
  }

  private pos(o: ModelOrder, who: string) {
    let p = o.positions.get(who);
    if (!p) {
      p = { units: 0, deposited: 0n, rebateClaimed: false, refundClaimed: false };
      o.positions.set(who, p);
    }
    return p;
  }

  join(id: number, who: string, units: number, now: bigint): Outcome {
    const o = this.orders[id - 1];
    if (this.status(o, now) !== Status.OPEN) return { ok: false, error: "InvalidStatus" };
    if (units === 0) return { ok: false, error: "InvalidUnits" };
    if (units > o.max - o.totalUnits) return { ok: false, error: "ExceedsCapacity" };
    const amt = BigInt(units) * o.base;
    const p = this.pos(o, who);
    p.units += units;
    p.deposited += amt;
    o.totalUnits += units;
    o.totalDeposits += amt;
    return { ok: true };
  }

  accept(id: number, who: string, now: bigint): Outcome {
    const o = this.orders[id - 1];
    if (who !== o.merchant) return { ok: false, error: "NotMerchant" };
    if (this.status(o, now) !== Status.AWAITING_ACCEPTANCE) return { ok: false, error: "InvalidStatus" };
    o.accepted = true;
    o.clearing = this.price(o, o.totalUnits);
    return { ok: true };
  }

  cancel(id: number, who: string, now: bigint): Outcome {
    const o = this.orders[id - 1];
    if (who !== o.merchant) return { ok: false, error: "NotMerchant" };
    if (this.status(o, now) !== Status.OPEN) return { ok: false, error: "InvalidStatus" };
    if (o.totalUnits !== 0) return { ok: false, error: "AlreadyContributed" };
    o.cancelled = true;
    return { ok: true };
  }

  merchantEntitlement(o: ModelOrder): bigint {
    return o.accepted ? BigInt(o.totalUnits) * o.clearing : 0n;
  }

  claimMerchant(id: number, now: bigint): Outcome {
    const o = this.orders[id - 1];
    void now;
    if (!o.accepted) return { ok: false, error: "InvalidStatus" };
    if (o.merchantClaimed) return { ok: false, error: "AlreadyClaimed" };
    o.merchantClaimed = true;
    const amount = this.merchantEntitlement(o);
    o.withdrawn += amount;
    return { ok: true, paid: { to: "payout", amount } };
  }

  rebateOf(o: ModelOrder, who: string): bigint {
    const p = o.positions.get(who);
    if (!p || !o.accepted || p.rebateClaimed) return 0n;
    return p.deposited - BigInt(p.units) * o.clearing;
  }

  refundOf(o: ModelOrder, who: string, now: bigint): bigint {
    const p = o.positions.get(who);
    const s = this.status(o, now);
    if (!p || p.units === 0 || p.refundClaimed) return 0n;
    return s === Status.FAILED_MINIMUM || s === Status.FAILED_ACCEPTANCE ? p.deposited : 0n;
  }

  claimRebate(id: number, who: string, now: bigint): Outcome {
    const o = this.orders[id - 1];
    void now;
    if (!o.accepted) return { ok: false, error: "InvalidStatus" };
    const p = o.positions.get(who);
    if (!p || p.units === 0) return { ok: false, error: "NoPosition" };
    if (p.rebateClaimed) return { ok: false, error: "AlreadyClaimed" };
    const amount = this.rebateOf(o, who);
    if (amount === 0n) return { ok: false, error: "NothingToClaim" };
    p.rebateClaimed = true;
    o.withdrawn += amount;
    return { ok: true, paid: { to: who, amount } };
  }

  claimRefund(id: number, who: string, now: bigint): Outcome {
    const o = this.orders[id - 1];
    const s = this.status(o, now);
    if (s !== Status.FAILED_MINIMUM && s !== Status.FAILED_ACCEPTANCE) return { ok: false, error: "InvalidStatus" };
    const p = o.positions.get(who);
    if (!p || p.units === 0) return { ok: false, error: "NoPosition" };
    if (p.refundClaimed || p.rebateClaimed) return { ok: false, error: "AlreadyClaimed" };
    p.refundClaimed = true;
    o.withdrawn += p.deposited;
    return { ok: true, paid: { to: who, amount: p.deposited } };
  }
}
