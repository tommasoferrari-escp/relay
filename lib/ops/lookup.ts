import type { FieldDef, LookupDef } from "../config";
import { defHash } from "../config";
import { DAY_MS } from "../env";
import { bad, denied, notFound } from "../errors";
import { lookupRecord } from "../sources/company";
import { FIRST_DAY, LAST_DAY, gridSize, lookupBits } from "./lookup_bits";
import type { OpDef } from "./types";

export { fieldStates, lookupBits } from "./lookup_bits";

/**
 * A short, fixed list of fields from one record.
 *
 * What may leave is decided when the company registers the lookup, never by the request: the request names a lookup and
 * its parameters and nothing else. Every field has one of four closed types. A value is released only if it is a day, a
 * number on the registered grid, true or false, or one of the words the company itself listed. Anything else in the
 * record (text, objects, lists, values off the grid) is released as null. So no text written in the record can reach
 * the agent, and with it no instruction hidden in that text.
 */
type In = { lookup: string; params: Record<string, string> };
type Value = string | number | boolean | null;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The registered field names, always in the same order, however the definition is stored. */
export const fieldNames = (def: LookupDef): string[] => Object.keys(def.fields).sort();
const own = (o: unknown, k: string): unknown => (o && typeof o === "object" && !Array.isArray(o) && Object.prototype.hasOwnProperty.call(o, k) ? (o as Record<string, unknown>)[k] : undefined);
const read = (row: Record<string, unknown>, path: string): unknown => path.split(".").reduce<unknown>(own, row);
const onGrid = (f: Extract<FieldDef, { type: "number" }>, n: number): number | null => {
  if (!Number.isFinite(n) || n < f.min - 1e-9 || n > f.max + 1e-9) return null;
  const k = Math.min(gridSize(f) - 1, Math.max(0, Math.round((n - f.min) / f.step)));
  return Number((f.min + k * f.step).toFixed(6));
};

/** Reduce one raw value from the record to its registered type, or to nothing. */
export function reduce(f: FieldDef, raw: unknown): Value {
  switch (f.type) {
    case "enum": return typeof raw === "string" && f.values.includes(raw) ? raw : null;
    case "boolean": return raw === true || raw === "true" || raw === 1 ? true : raw === false || raw === "false" || raw === 0 ? false : null;
    case "date": {
      const t = typeof raw === "number" ? raw : typeof raw === "string" && raw.length <= 40 ? Date.parse(raw) : raw instanceof Date ? raw.getTime() : NaN;
      return Number.isFinite(t) && t >= FIRST_DAY && t < LAST_DAY + DAY_MS ? new Date(t).toISOString().slice(0, 10) : null;
    }
    case "number": return typeof raw === "number" ? onGrid(f, raw) : typeof raw === "string" && /^-?\d{1,15}(\.\d{1,9})?$/.test(raw) ? onGrid(f, Number(raw)) : null;
    default: return null;
  }
}
/** Is this exactly a value the field's type can produce? Asked again at release, whatever compute did. */
function allowed(f: FieldDef, v: unknown): boolean {
  if (v === null) return true;
  switch (f.type) {
    case "enum": return typeof v === "string" && f.values.includes(v);
    case "boolean": return typeof v === "boolean";
    case "date": return typeof v === "string" && DAY.test(v) && reduce(f, v) === v;
    case "number": return typeof v === "number" && onGrid(f, v) === v;
    default: return false;
  }
}

export const lookup: OpDef<In> = {
  normalize(ctx, input) {
    // The company's own switch comes first. While it is off, nothing below runs, whatever a grant says.
    if (ctx.app.allow_fields !== true) throw denied("fields_off", "This company has not switched on field lookups");
    const def = ctx.app.config.lookups?.[input.lookup];
    if (!def) throw notFound("unknown_lookup", "That lookup is not registered");
    const pinned = ctx.grant.params.lookups?.[input.lookup];
    if (!pinned) throw denied("not_in_grant", "This grant does not allow that lookup");
    if (pinned !== defHash(def)) throw denied("definition_changed", "This lookup changed after the agent was given it. Save the agent's questions again.");
    const names = Object.keys(def.params);
    const given = Object.keys(input.params ?? {});
    if (given.length !== names.length || names.some((n) => !(n in input.params))) throw bad("invalid_params", `This lookup takes exactly: ${names.join(", ") || "no parameters"}`);
    const params: Record<string, string> = {};
    for (const n of names) {
      const v = String(input.params[n]);
      if (!new RegExp(`^(?:${def.params[n].pattern})$`).test(v)) throw bad("invalid_params", `Parameter "${n}" does not have the registered format`);
      params[n] = v;
    }
    return { lookup: input.lookup, params };
  },
  bits(ctx, i) {
    return lookupBits(ctx.app.config.lookups![i.lookup]);
  },
  async run(ctx, i) {
    const def = ctx.app.config.lookups![i.lookup];
    const names = fieldNames(def);
    const sources = names.map((n) => def.fields[n].from);
    const row = await lookupRecord(ctx.app, { connector: def.connector, query: def.query, path: def.path, tool: def.tool, conditions: sources.map((field) => ({ field })) }, Object.keys(def.params).map((n) => i.params[n]), i.params);
    const fields: Record<string, Value> = {};
    for (const n of names) fields[n] = row ? reduce(def.fields[n], read(row, def.fields[n].from)) : null;
    return { output: { found: !!row, fields }, meta: { engine: "rules", fields_read: row ? new Set(sources).size : 0 } };
  },
  release(ctx, i, out) {
    const def = ctx.app.config.lookups![i.lookup];
    const names = fieldNames(def);
    const got = Object.keys(out?.fields ?? {});
    if (got.length !== names.length || names.some((n, k) => got[k] !== n)) return "fields are not exactly the registered list";
    for (const n of names) {
      if (!allowed(def.fields[n], out.fields[n])) return `field "${n}" is not a value of its registered type`;
      if (!out.found && out.fields[n] !== null) return "a record that was not found has no fields";
    }
    return null;
  },
};
