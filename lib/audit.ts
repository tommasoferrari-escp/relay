import { canonical, newId, sha256 } from "./crypto";
import { isUniqueViolation, one, q } from "./db";

export type EventRow = { chain: string; seq: number; id: string; ts: number; type: string; app_id: string | null; grant_id: string | null; operation: string | null; detail: any; prev_hash: string; hash: string };
type NewEvent = { chain: string; type: string; app_id?: string | null; grant_id?: string | null; operation?: string | null; detail?: Record<string, unknown> };

const GENESIS = "0".repeat(64);
const body = (e: Pick<EventRow, "id" | "ts" | "type" | "app_id" | "grant_id" | "operation" | "detail">) =>
  canonical({ id: e.id, ts: e.ts, type: e.type, app_id: e.app_id, grant_id: e.grant_id, operation: e.operation, detail: e.detail });

/** Append to a hash chain. Each entry commits to the one before it, so any later edit is detectable. */
export async function appendEvent(e: NewEvent): Promise<{ id: string; hash: string }> {
  const id = newId("ev");
  const base = { id, ts: Date.now(), type: e.type, app_id: e.app_id ?? null, grant_id: e.grant_id ?? null, operation: e.operation ?? null, detail: e.detail ?? {} };
  for (let attempt = 0; attempt < 8; attempt++) {
    const last = await one<{ seq: number; hash: string }>("select seq, hash from events where chain = $1 order by seq desc limit 1", [e.chain]);
    const prev = last?.hash ?? GENESIS;
    const hash = sha256(prev + body(base));
    try {
      await q("insert into events (chain, seq, id, ts, type, app_id, grant_id, operation, detail, prev_hash, hash) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)",
        [e.chain, (last?.seq ?? 0) + 1, id, base.ts, base.type, base.app_id, base.grant_id, base.operation, JSON.stringify(base.detail), prev, hash]);
      return { id, hash };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new Error("audit log is busy, try again");
}

export async function verifyChain(chain: string): Promise<{ ok: boolean; length: number; broken_at?: number; head?: string }> {
  const rows = await q<EventRow>("select * from events where chain = $1 order by seq asc", [chain]);
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev || r.hash !== sha256(prev + body(r))) return { ok: false, length: rows.length, broken_at: r.seq };
    prev = r.hash;
  }
  return { ok: true, length: rows.length, head: prev };
}

export const listEvents = (chain: string, limit = 100) => q<EventRow>("select * from events where chain = $1 order by seq desc limit $2", [chain, limit]);
export const listAppEvents = (appId: string, limit = 200) => q<EventRow>("select * from events where app_id = $1 order by ts desc limit $2", [appId, limit]);
export const getEvent = (id: string) => one<EventRow>("select * from events where id = $1", [id]);
export const subjectChain = (subjectId: string) => `s:${subjectId}`;
export const appChain = (appId: string) => `a:${appId}`;
