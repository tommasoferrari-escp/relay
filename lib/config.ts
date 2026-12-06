import { canonical, sha256 } from "./crypto";
import { bad } from "./errors";

export type Candidate = { id: string; label: string; description: string };
export type CandidateSet = { title: string; items: Candidate[] };
export type Condition = { field: string; op: string; value?: unknown; fail: string };
export type CheckDef = { title: string; connector: string; query?: string; path?: string; tool?: string; params: Record<string, { pattern: string }>; conditions: Condition[] };
export type AggregateDef =
  | { title: string; kind: "personal"; direction: "spend" | "income"; category: string; months: number; metric: "monthly_average" | "total"; buckets: number[] }
  | { title: string; kind: "company"; connector: string; query: string; buckets: number[]; min_group?: number };
/** One field a lookup may release. Four closed types: there is no free-text type, so text from a record can never be released. */
export type FieldDef =
  | { from: string; type: "enum"; values: string[] }
  | { from: string; type: "boolean" }
  | { from: string; type: "date" }
  | { from: string; type: "number"; min: number; max: number; step: number };
export type LookupDef = { title: string; connector: string; query?: string; path?: string; tool?: string; params: Record<string, { pattern: string }>; fields: Record<string, FieldDef> };
export const MAX_LOOKUP_FIELDS = 5;
export type ProfileDef = { title: string; attributes: { key: string; label: string; options: { id: string; label: string; hints?: string[] }[] }[] };
export type AppConfig = {
  candidate_sets?: Record<string, CandidateSet>;
  checks?: Record<string, CheckDef>;
  aggregates?: Record<string, AggregateDef>;
  profiles?: Record<string, ProfileDef>;
  /** Field lists a company may let an agent read from one record. Usable only while the company's switch is on. */
  lookups?: Record<string, LookupDef>;
  /** Extra live sources this app offers people in the approval window. A bank or a calendar fits any app; these fit only some. */
  sources?: OptInSource[];
};
export const OPT_IN_SOURCES = ["stripe", "github"] as const;
export type OptInSource = (typeof OPT_IN_SOURCES)[number];

export const CATEGORIES = ["groceries", "eating_out", "transport", "housing", "utilities", "subscriptions", "shopping", "travel", "health", "other"] as const;
export const CONDITION_OPS = ["eq", "ne", "gt", "gte", "lt", "lte", "in", "not_in", "is_true", "is_false", "exists", "within_days", "older_than_days"];
const ID = /^[a-z0-9_-]{1,40}$/;
const CODE = /^[a-z0-9_]{1,40}$/;
const FIELD = /^[A-Za-z_][A-Za-z0-9_.]{0,60}$/;
const ENUM_VALUE = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,31}$/;

export const defHash = (def: unknown) => sha256(canonical(def)).slice(0, 16);

/**
 * Patterns for check parameters run on every call, on a shared server. Only a subset that always matches quickly is accepted:
 * no repeated groups, no backreferences, no look-around. Character classes, literals, `?`, and repeats of single tokens are fine.
 */
export function assertSafePattern(pattern: string, what: string): void {
  if (pattern.length > 120) throw bad("invalid_config", `${what}: pattern is too long`);
  if (/\)\s*(?:[*+]|\{)/.test(pattern) || /\\[1-9]|\\k</.test(pattern) || /\(\?(?:[=!]|<[=!])/.test(pattern))
    throw bad("invalid_config", `${what}: patterns may not repeat a group, use backreferences or look-around`);
  if ((pattern.match(/[*+]|\{\d*,\d*\}/g) ?? []).length > 4) throw bad("invalid_config", `${what}: at most 4 repeats in a pattern`);
  try { new RegExp(pattern); } catch { throw bad("invalid_config", `${what}: pattern is not a valid expression`); }
}

const str = (v: unknown, max: number, what: string): string => {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw bad("invalid_config", `${what} must be text of at most ${max} characters`);
  return v.trim();
};
const ascending = (b: unknown, what: string): number[] => {
  if (!Array.isArray(b) || b.length < 2 || b.length > 7 || b.some((x) => typeof x !== "number" || !isFinite(x))) throw bad("invalid_config", `${what}: buckets must be 2 to 7 numbers`);
  for (let i = 1; i < b.length; i++) if (b[i] <= b[i - 1]) throw bad("invalid_config", `${what}: buckets must increase`);
  return b as number[];
};

/**
 * Guard for SQL a company registers. Only a single read statement is allowed, and Relay always passes values as parameters.
 * The built-in sample connector runs on Relay's own database, so there the query must have exactly one shape:
 * SELECT ... FROM demo_orders|demo_customers [WHERE ...], with no joins, subqueries, unions or function tricks.
 */
export function assertSafeSelect(sql: string, sampleOnly: boolean): void {
  const s = sql.trim();
  if (s.length > 1000 || !/^select\b/i.test(s) || /;|--|\/\*/.test(s)) throw bad("invalid_config", "query must be one SELECT statement without comments");
  if (/\b(insert|update|delete|drop|alter|create|grant|revoke|truncate|copy|call|do|set|into|execute|prepare|listen|notify|vacuum|lock)\b/i.test(s) || /pg_|information_schema|dblink|lo_import|lo_export|current_setting|set_config|query_to_xml|xpath/i.test(s))
    throw bad("invalid_config", "query may only read data");
  if (sampleOnly && !SAMPLE_QUERY.test(s)) throw bad("invalid_config", "the sample connector accepts only: SELECT columns (or count(*)) FROM demo_orders or demo_customers, with simple WHERE comparisons joined by AND");
}

// The sample connector reads Relay's own database, so its queries are matched against one fixed shape instead of being filtered:
// plain column names or count(*), one demo table, and comparisons of a column with a parameter, a quoted text or a number.
const COL = "[a-z_][a-z0-9_]*";
const VALUE = "(?:\\$[1-4]|'[^'\\\\]{0,60}'|\\d{1,12}(?:\\.\\d{1,6})?|true|false)";
const COMPARE = `${COL}\\s*(?:=|<>|<=|>=|<|>)\\s*${VALUE}`;
const SAMPLE_QUERY = new RegExp(`^select\\s+(?:count\\(\\*\\)(?:::int)?(?:\\s+as\\s+${COL})?|${COL}(?:\\s*,\\s*${COL}){0,11})\\s+from\\s+demo_(?:orders|customers)(?:\\s+where\\s+${COMPARE}(?:\\s+and\\s+${COMPARE}){0,5})?$`, "i");

export function validateConfig(input: unknown): AppConfig {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw bad("invalid_config", "config must be an object");
  const c = input as Record<string, any>;
  const out: AppConfig = {};
  const each = (section: string, fn: (id: string, v: any) => any) => {
    const sec = c[section];
    if (sec === undefined) return undefined;
    if (!sec || typeof sec !== "object" || Array.isArray(sec)) throw bad("invalid_config", `${section} must be an object`);
    const ids = Object.keys(sec);
    if (ids.length > 30) throw bad("invalid_config", `${section}: at most 30 entries`);
    const res: Record<string, any> = {};
    for (const id of ids) {
      if (!ID.test(id)) throw bad("invalid_config", `${section}: "${id}" is not a valid id (lowercase letters, digits, - and _)`);
      res[id] = fn(id, sec[id]);
    }
    return res;
  };

  out.candidate_sets = each("candidate_sets", (id, v) => {
    if (!Array.isArray(v?.items) || v.items.length < 3 || v.items.length > 20) throw bad("invalid_config", `candidate set ${id}: 3 to 20 items`);
    const seen = new Set<string>();
    const items = v.items.map((it: any) => {
      if (!ID.test(it?.id ?? "") || seen.has(it.id)) throw bad("invalid_config", `candidate set ${id}: item ids must be unique and simple`);
      seen.add(it.id);
      return { id: it.id, label: str(it.label, 80, "item label"), description: typeof it.description === "string" ? it.description.slice(0, 300) : "" };
    });
    return { title: str(v.title ?? id, 80, "title"), items };
  });

  out.checks = each("checks", (id, v) => {
    const connector = str(v?.connector, 60, `check ${id}: connector`);
    const params: Record<string, { pattern: string }> = {};
    for (const [k, p] of Object.entries(v?.params ?? {})) {
      if (!FIELD.test(k)) throw bad("invalid_config", `check ${id}: bad parameter name`);
      const pattern = str((p as any)?.pattern, 120, `check ${id}: pattern`);
      assertSafePattern(pattern, `check ${id}`);
      params[k] = { pattern };
    }
    if (Object.keys(params).length > 4) throw bad("invalid_config", `check ${id}: at most 4 parameters`);
    if (!Array.isArray(v?.conditions) || !v.conditions.length || v.conditions.length > 15) throw bad("invalid_config", `check ${id}: 1 to 15 conditions`);
    // The contract allows 4 bits per answer: "ok", "not_found" and at most 14 distinct reason codes.
    if (new Set(v.conditions.map((c: any) => c?.fail)).size > 14) throw bad("invalid_config", `check ${id}: at most 14 different fail codes`);
    const conditions = v.conditions.map((cnd: any) => {
      if (!FIELD.test(cnd?.field ?? "") || !CONDITION_OPS.includes(cnd?.op) || !CODE.test(cnd?.fail ?? "")) throw bad("invalid_config", `check ${id}: each condition needs field, op and fail code`);
      if (["ok", "not_found"].includes(cnd.fail)) throw bad("invalid_config", `check ${id}: "ok" and "not_found" are reserved codes`);
      return { field: cnd.field, op: cnd.op, value: cnd.value, fail: cnd.fail };
    });
    const def: CheckDef = { title: str(v.title ?? id, 80, "title"), connector, params, conditions };
    if (typeof v.query === "string") { assertSafeSelect(v.query, connector === "sample"); def.query = v.query.trim(); }
    else if (typeof v.path === "string" && /^\/[A-Za-z0-9_\-./{}]{0,200}$/.test(v.path)) def.path = v.path;
    else if (typeof v.tool === "string" && /^[A-Za-z0-9_.\/-]{1,80}$/.test(v.tool)) def.tool = v.tool;
    else throw bad("invalid_config", `check ${id}: needs a query (database), a path (REST, Stripe, HubSpot) or a tool (MCP server)`);
    return def;
  });

  out.aggregates = each("aggregates", (id, v) => {
    const title = str(v?.title ?? id, 80, "title");
    const buckets = ascending(v?.buckets, `aggregate ${id}`);
    if (v?.kind === "company") {
      const connector = str(v.connector, 60, `aggregate ${id}: connector`);
      const query = str(v.query, 1000, `aggregate ${id}: query`);
      assertSafeSelect(query, connector === "sample");
      // Company totals are head counts. Groups smaller than the minimum are never shown, and the minimum cannot go below 10.
      if (!/^select\s+count\s*\(/i.test(query)) throw bad("invalid_config", `aggregate ${id}: a company total must be a count, starting with SELECT count(...)`);
      return { title, kind: "company", connector, query, buckets, min_group: typeof v.min_group === "number" ? Math.max(10, Math.floor(v.min_group)) : 10 };
    }
    if (!["spend", "income"].includes(v?.direction)) throw bad("invalid_config", `aggregate ${id}: direction is spend or income`);
    if (v.category !== "all" && !(CATEGORIES as readonly string[]).includes(v.category)) throw bad("invalid_config", `aggregate ${id}: unknown category`);
    if (![1, 3, 6, 12].includes(v.months)) throw bad("invalid_config", `aggregate ${id}: months is 1, 3, 6 or 12`);
    return { title, kind: "personal", direction: v.direction, category: v.category, months: v.months, metric: v.metric === "total" ? "total" : "monthly_average", buckets };
  });

  out.profiles = each("profiles", (id, v) => {
    if (!Array.isArray(v?.attributes) || !v.attributes.length || v.attributes.length > 8) throw bad("invalid_config", `profile ${id}: 1 to 8 attributes`);
    const keys = new Set<string>();
    const attributes = v.attributes.map((a: any) => {
      if (!ID.test(a?.key ?? "") || keys.has(a.key)) throw bad("invalid_config", `profile ${id}: attribute keys must be unique and simple`);
      keys.add(a.key);
      if (!Array.isArray(a.options) || a.options.length < 2 || a.options.length > 12) throw bad("invalid_config", `profile ${id}: 2 to 12 options per attribute`);
      const oids = new Set<string>();
      const options = a.options.map((o: any) => {
        if (!ID.test(o?.id ?? "") || oids.has(o.id)) throw bad("invalid_config", `profile ${id}: option ids must be unique and simple`);
        oids.add(o.id);
        return { id: o.id, label: str(o.label, 60, "option label"), hints: Array.isArray(o.hints) ? o.hints.filter((h: unknown) => typeof h === "string").slice(0, 12).map((h: string) => h.slice(0, 40).toLowerCase()) : [] };
      });
      return { key: a.key, label: str(a.label, 60, "attribute label"), options };
    });
    return { title: str(v.title ?? id, 80, "title"), attributes };
  });

  out.lookups = each("lookups", (id, v) => {
    const connector = str(v?.connector, 60, `lookup ${id}: connector`);
    const params: Record<string, { pattern: string }> = {};
    for (const [k, p] of Object.entries(v?.params ?? {})) {
      if (!FIELD.test(k)) throw bad("invalid_config", `lookup ${id}: bad parameter name`);
      const pattern = str((p as any)?.pattern, 120, `lookup ${id}: pattern`);
      assertSafePattern(pattern, `lookup ${id}`);
      params[k] = { pattern };
    }
    if (Object.keys(params).length > 4) throw bad("invalid_config", `lookup ${id}: at most 4 parameters`);
    if (!v?.fields || typeof v.fields !== "object" || Array.isArray(v.fields)) throw bad("invalid_config", `lookup ${id}: fields must be an object`);
    const names = Object.keys(v.fields);
    if (!names.length || names.length > MAX_LOOKUP_FIELDS) throw bad("invalid_config", `lookup ${id}: 1 to ${MAX_LOOKUP_FIELDS} fields`);
    const fields: Record<string, FieldDef> = {};
    for (const name of names) {
      const f = v.fields[name];
      if (!CODE.test(name) || !FIELD.test(f?.from ?? "")) throw bad("invalid_config", `lookup ${id}: each field needs a simple name and a "from" column or path`);
      if (f.type === "enum") {
        if (!Array.isArray(f.values) || f.values.length < 2 || f.values.length > 16 || new Set(f.values).size !== f.values.length || f.values.some((x: unknown) => typeof x !== "string" || !ENUM_VALUE.test(x)))
          throw bad("invalid_config", `lookup ${id}: field ${name} needs 2 to 16 different values of letters, digits, space, - and _ (at most 32 characters)`);
        fields[name] = { from: f.from, type: "enum", values: [...f.values] };
      } else if (f.type === "boolean" || f.type === "date") fields[name] = { from: f.from, type: f.type };
      else if (f.type === "number") {
        const ok = [f.min, f.max, f.step].every((x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1e12) && f.step > 0 && f.max > f.min;
        if (!ok || (f.max - f.min) / f.step > 65534) throw bad("invalid_config", `lookup ${id}: field ${name} needs min, max and step with at most 65,535 possible values`);
        fields[name] = { from: f.from, type: "number", min: f.min, max: f.max, step: f.step };
      } else throw bad("invalid_config", `lookup ${id}: field ${name} must be of type enum, boolean, date or number`);
    }
    const def: LookupDef = { title: str(v.title ?? id, 80, "title"), connector, params, fields };
    if (typeof v.query === "string") { assertSafeSelect(v.query, connector === "sample"); def.query = v.query.trim(); }
    else if (typeof v.path === "string" && /^\/[A-Za-z0-9_\-./{}]{0,200}$/.test(v.path)) def.path = v.path;
    else if (typeof v.tool === "string" && /^[A-Za-z0-9_.\/-]{1,80}$/.test(v.tool)) def.tool = v.tool;
    else throw bad("invalid_config", `lookup ${id}: needs a query (database), a path (REST, Stripe, HubSpot) or a tool (MCP server)`);
    return def;
  });

  if (c.sources !== undefined) {
    if (!Array.isArray(c.sources) || c.sources.some((x: unknown) => !(OPT_IN_SOURCES as readonly unknown[]).includes(x))) throw bad("invalid_config", `sources is a list from: ${OPT_IN_SOURCES.join(", ")}`);
    if (c.sources.length) out.sources = [...new Set(c.sources as OptInSource[])];
  }

  for (const k of Object.keys(out) as (keyof AppConfig)[]) if (out[k] === undefined) delete out[k];
  return out;
}
