import { NO_DEVICE } from "../apps";
import type { AggregateDef } from "../config";
import { defHash } from "../config";
import { log2 } from "../contracts";
import { DAY_MS } from "../env";
import { bad, denied, notFound } from "../errors";
import { scalar } from "../sources/company";
import { transactionsFor } from "../sources/transactions";
import type { OpDef } from "./types";

type In = { aggregate: string };

export function bucketOf(value: number, edges: number[]): { bucket: number; from: number | null; to: number | null } {
  let b = 0;
  while (b < edges.length && value >= edges[b]) b++;
  return { bucket: b, from: b === 0 ? null : edges[b - 1], to: b === edges.length ? null : edges[b] };
}
const defOf = (ctx: { app: { config: { aggregates?: Record<string, AggregateDef> } } }, id: string) => ctx.app.config.aggregates![id];

export const aggregate: OpDef<In> = {
  normalize(ctx, input) {
    const def = ctx.app.config.aggregates?.[input.aggregate];
    if (!def) throw notFound("unknown_aggregate", "That total is not registered");
    const pinned = ctx.grant.params.aggregates?.[input.aggregate];
    if (!pinned) throw denied("not_in_grant", "This grant does not cover that total");
    if (pinned !== defHash(def)) throw denied("definition_changed", "This total changed after it was approved. Ask for approval again.");
    if ((def.kind === "personal") !== (ctx.grant.kind === "person")) throw bad("wrong_mode", "This total does not match the kind of grant");
    return { aggregate: input.aggregate };
  },
  bits(ctx, i) {
    const def = defOf(ctx, i.aggregate);
    return Math.ceil(log2(def.buckets.length + 1 + (def.kind === "company" ? 1 : 0)) * 100) / 100;
  },
  async run(ctx, i) {
    const def = defOf(ctx, i.aggregate);
    if (def.kind === "company") {
      const v = await scalar(ctx.app, def);
      if (v < (def.min_group ?? 10)) return { output: { bucket: -1, from: null, to: null }, meta: { engine: "rules", suppressed: true } };
      return { output: bucketOf(v, def.buckets), meta: { engine: "rules" } };
    }
    const since = ctx.now - def.months * 30 * DAY_MS;
    const rows = (await transactionsFor(ctx.grant.subject_id!, ctx.grant.params.device ?? NO_DEVICE)).filter((t) => t.d >= since && t.d <= ctx.now)
      .filter((t) => (def.direction === "income" ? t.a > 0 : t.a < 0 && (def.category === "all" ? t.c !== "income" : t.c === def.category)));
    const total = rows.reduce((s, t) => s + Math.abs(t.a), 0);
    const value = def.metric === "total" ? total : total / def.months;
    return { output: bucketOf(value, def.buckets), meta: { engine: "rules", rows_read: rows.length } };
  },
  release(ctx, i, out) {
    const def = defOf(ctx, i.aggregate);
    if (out.bucket === -1) return def.kind === "company" ? null : "unexpected suppressed bucket";
    const exp = bucketOf(out.from ?? -Infinity, def.buckets);
    return out.bucket >= 0 && out.bucket <= def.buckets.length && exp.bucket === out.bucket ? null : "bucket does not match the registered ranges";
  },
};
