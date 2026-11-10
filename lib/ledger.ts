import type { Contract } from "./contracts";
import { one, q } from "./db";
import { DAY_MS } from "./env";
import { limited } from "./errors";

const PERIOD = 30 * DAY_MS;
export const periodStart = (grantCreatedAt: number, now: number) => grantCreatedAt + Math.floor((now - grantCreatedAt) / PERIOD) * PERIOD;

export async function remaining(grant: { id: string; created_at: number }, c: Contract, now = Date.now()) {
  const row = await one<{ bits: number; calls: number }>("select bits, calls from ledger where grant_id = $1 and operation = $2 and period_start = $3", [grant.id, c.operation, periodStart(grant.created_at, now)]);
  return {
    bits_left: Math.max(0, +(c.disclosure.bits_per_30_days - (row?.bits ?? 0)).toFixed(2)),
    calls_left: Math.max(0, c.disclosure.calls_per_30_days - (row?.calls ?? 0)),
    resets_at: new Date(periodStart(grant.created_at, now) + PERIOD).toISOString(),
  };
}

/** Charge the disclosure budget before any data is fetched. If it does not fit, nothing runs. */
export async function reserve(grant: { id: string; created_at: number }, c: Contract, bits: number, now = Date.now()) {
  const ps = periodStart(grant.created_at, now);
  await q("insert into ledger (grant_id, operation, period_start, bits, calls) values ($1,$2,$3,0,0) on conflict do nothing", [grant.id, c.operation, ps]);
  const rows = await q("update ledger set bits = bits + $1, calls = calls + 1 where grant_id = $2 and operation = $3 and period_start = $4 and bits + $1 <= $5 and calls + 1 <= $6 returning bits",
    [bits, grant.id, c.operation, ps, c.disclosure.bits_per_30_days, c.disclosure.calls_per_30_days]);
  if (!rows.length) throw limited("budget_exhausted", "The disclosure budget for this grant is used up for this period", await remaining(grant, c, now));
}

export const getAnswer = (grantId: string, op: string, inputHash: string, epoch: number) =>
  one<{ output: any; receipt_id: string }>("select output, receipt_id from answers where grant_id = $1 and operation = $2 and input_hash = $3 and epoch = $4", [grantId, op, inputHash, epoch]);

export async function putAnswer(grantId: string, op: string, inputHash: string, epoch: number, output: unknown, receiptId: string) {
  await q("insert into answers (grant_id, operation, input_hash, epoch, output, receipt_id, created_at) values ($1,$2,$3,$4,$5::text::jsonb,$6,$7) on conflict do nothing",
    [grantId, op, inputHash, epoch, JSON.stringify(output), receiptId, Date.now()]);
}
