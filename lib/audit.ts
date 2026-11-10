import { canonical, hmac, newId } from "./crypto";
import { isUniqueViolation, one, q } from "./db";

export type EventRow = { chain: string; seq: number; id: string; ts: number; type: string; app_id: string | null; grant_id: string | null; operation: string | null; detail: any; prev_hash: string; hash: string };
type NewEvent = { chain: string; type: string; app_id?: string | null; grant_id?: string | null; operation?: string | null; detail?: Record<string, unknown> };

const GENESIS = "0".repeat(64);
const body = (e: Pick<EventRow, "id" | "ts" | "type" | "app_id" | "grant_id" | "operation" | "detail">) =>
  canonical({ id: e.id, ts: e.ts, type: e.type, app_id: e.app_id, grant_id: e.grant_id, operation: e.operation, detail: e.detail });

const seal = (prev: string, e: Parameters<typeof body>[0]) => hmac("audit-entry", prev + body(e));
const headMac = (chain: string, seq: number, hash: string) => hmac("audit-head", `${chain}|${seq}|${hash}`);

/**
 * Append to a sealed chain. Each entry commits to the one before it, and the seal is keyed with the master key,
 * so someone who can only write to the database cannot re-seal an edited history. The newest position is kept
 * in a separately sealed head record, so cutting entries off the end shows as well.
 */
export async function appendEvent(e: NewEvent): Promise<{ id: string; hash: string }> {
  const id = newId("ev");
  const base = { id, ts: Date.now(), type: e.type, app_id: e.app_id ?? null, grant_id: e.grant_id ?? null, operation: e.operation ?? null, detail: e.detail ?? {} };
  for (let attempt = 0; attempt < 8; attempt++) {
    const last = await one<{ seq: number; hash: string }>("select seq, hash from events where chain = $1 order by seq desc limit 1", [e.chain]);
    const prev = last?.hash ?? GENESIS;
    const hash = seal(prev, base);
    const seq = (last?.seq ?? 0) + 1;
    try {
      await q("insert into events (chain, seq, id, ts, type, app_id, grant_id, operation, detail, prev_hash, hash) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::text::jsonb,$10,$11)",
        [e.chain, seq, id, base.ts, base.type, base.app_id, base.grant_id, base.operation, JSON.stringify(base.detail), prev, hash]);
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      continue;
    }
    await q(`insert into chain_heads (chain, seq, hash, mac) values ($1,$2,$3,$4)
             on conflict (chain) do update set seq = excluded.seq, hash = excluded.hash, mac = excluded.mac where chain_heads.seq < excluded.seq`, [e.chain, seq, hash, headMac(e.chain, seq, hash)]);
    return { id, hash };
  }
  throw new Error("audit log is busy, try again");
}

/**
 * Check a chain from the first entry to the sealed head. Detects edited, removed, reordered and re-sealed entries, and a cut-off tail.
 * Not detected without an outside witness: restoring the whole chain and its head to an earlier saved state.
 */
export async function verifyChain(chain: string): Promise<{ ok: boolean; length: number; broken_at?: number; head?: string }> {
  const rows = await q<EventRow>("select * from events where chain = $1 order by seq asc", [chain]);
  let prev = GENESIS;
  let expected = 1;
  for (const r of rows) {
    if (r.seq !== expected || r.prev_hash !== prev || r.hash !== seal(prev, r)) return { ok: false, length: rows.length, broken_at: Math.min(r.seq, expected) };
    prev = r.hash;
    expected++;
  }
  const head = await one<{ seq: number; hash: string; mac: string }>("select seq, hash, mac from chain_heads where chain = $1", [chain]);
  if (!head) return rows.length ? { ok: false, length: rows.length, broken_at: rows.length } : { ok: true, length: 0, head: prev };
  if (head.mac !== headMac(chain, head.seq, head.hash) || head.seq !== rows.length || head.hash !== prev) return { ok: false, length: rows.length, broken_at: Math.min(head.seq, rows.length) + (head.seq > rows.length ? 1 : 0) };
  return { ok: true, length: rows.length, head: prev };
}

export const listEvents = (chain: string, limit = 100) => q<EventRow>("select * from events where chain = $1 order by seq desc limit $2", [chain, limit]);
export const listAppEvents = (appId: string, limit = 200) => q<EventRow>("select * from events where app_id = $1 order by ts desc limit $2", [appId, limit]);
export const getEvent = (id: string) => one<EventRow>("select * from events where id = $1", [id]);
export const subjectChain = (subjectId: string) => `s:${subjectId}`;
export const appChain = (appId: string) => `a:${appId}`;

/** Calls per operation for one app over the last 30 days: what was released, what was refused, and the bits charged. */
export async function usageSummary(appId: string): Promise<{ operation: string; released: number; refused: number; bits: number }[]> {
  const since = Date.now() - 30 * 86_400_000;
  const rows = await q<{ operation: string; type: string; n: number; bits: number | null }>(
    `select operation, type, count(*)::int as n, sum(case when type = 'operation.released' then (detail->>'bits')::double precision else 0 end) as bits
       from events where app_id = $1 and ts >= $2 and operation is not null and type in ('operation.released', 'operation.refused', 'operation.blocked')
      group by operation, type`, [appId, since]);
  const out = new Map<string, { operation: string; released: number; refused: number; bits: number }>();
  for (const r of rows) {
    const o = out.get(r.operation) ?? { operation: r.operation, released: 0, refused: 0, bits: 0 };
    if (r.type === "operation.released") { o.released += r.n; o.bits += Number(r.bits ?? 0); } else o.refused += r.n;
    out.set(r.operation, o);
  }
  return [...out.values()].sort((a, b) => a.operation.localeCompare(b.operation));
}
