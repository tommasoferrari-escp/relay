import type { CheckDef, Condition } from "../config";
import { defHash } from "../config";
import { log2 } from "../contracts";
import { DAY_MS } from "../env";
import { bad, denied, notFound } from "../errors";
import { lookupRecord } from "../sources/company";
import type { OpDef } from "./types";

type In = { check: string; params: Record<string, string> };

const field = (row: Record<string, unknown>, path: string): unknown => path.split(".").reduce<any>((o, k) => (o && typeof o === "object" ? o[k] : undefined), row);
const asTime = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && !isNaN(Date.parse(v)) ? Date.parse(v) : v instanceof Date ? v.getTime() : null);

export function passes(c: Condition, row: Record<string, unknown>, now: number): boolean {
  const v = field(row, c.field);
  switch (c.op) {
    case "eq": return v === c.value || String(v) === String(c.value);
    case "ne": return !(v === c.value || String(v) === String(c.value));
    case "gt": return Number(v) > Number(c.value);
    case "gte": return Number(v) >= Number(c.value);
    case "lt": return Number(v) < Number(c.value);
    case "lte": return Number(v) <= Number(c.value);
    case "in": return Array.isArray(c.value) && c.value.map(String).includes(String(v));
    case "not_in": return Array.isArray(c.value) && !c.value.map(String).includes(String(v));
    case "is_true": return v === true || v === "true" || v === 1;
    case "is_false": return v === false || v === "false" || v === 0 || v === null || v === undefined;
    case "exists": return v !== null && v !== undefined && v !== "";
    case "within_days": { const t = asTime(v); return t !== null && now - t <= Number(c.value) * DAY_MS; }
    case "older_than_days": { const t = asTime(v); return t !== null && now - t > Number(c.value) * DAY_MS; }
    default: return false;
  }
}
export const reasonCodes = (def: CheckDef) => ["ok", "not_found", ...new Set(def.conditions.map((c) => c.fail))];

export const check: OpDef<In> = {
  normalize(ctx, input) {
    const def = ctx.app.config.checks?.[input.check];
    if (!def) throw notFound("unknown_check", "That check is not registered");
    const pinned = ctx.grant.params.checks?.[input.check];
    if (!pinned) throw denied("not_in_grant", "This grant does not allow that check");
    if (pinned !== defHash(def)) throw denied("definition_changed", "This check changed after the policy was set. Create a new policy grant.");
    const names = Object.keys(def.params);
    const given = Object.keys(input.params ?? {});
    if (given.length !== names.length || names.some((n) => !(n in input.params))) throw bad("invalid_params", `This check takes exactly: ${names.join(", ") || "no parameters"}`);
    const params: Record<string, string> = {};
    for (const n of names) {
      const v = String(input.params[n]);
      if (!new RegExp(`^(?:${def.params[n].pattern})$`).test(v)) throw bad("invalid_params", `Parameter "${n}" does not have the registered format`);
      params[n] = v;
    }
    return { check: input.check, params };
  },
  bits(ctx, i) {
    return Math.ceil(log2(reasonCodes(ctx.app.config.checks![i.check]).length) * 100) / 100;
  },
  async run(ctx, i) {
    const def = ctx.app.config.checks![i.check];
    const names = Object.keys(def.params);
    const row = await lookupRecord(ctx.app, def, names.map((n) => i.params[n]), i.params);
    if (!row) return { output: { answer: false, reason: "not_found" }, meta: { engine: "rules", fields_read: 0 } };
    const failed = def.conditions.find((c) => !passes(c, row, ctx.now));
    return { output: failed ? { answer: false, reason: failed.fail } : { answer: true, reason: "ok" }, meta: { engine: "rules", fields_read: new Set(def.conditions.map((c) => c.field)).size } };
  },
  release(ctx, i, out) {
    return reasonCodes(ctx.app.config.checks![i.check]).includes(out.reason) ? null : "reason is not a registered code";
  },
};
