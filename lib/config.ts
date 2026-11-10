import { canonical, sha256 } from "./crypto";
import { bad } from "./errors";

export type Candidate = { id: string; label: string; description: string };
export type CandidateSet = { title: string; items: Candidate[] };
export type Condition = { field: string; op: string; value?: unknown; fail: string };
export type CheckDef = { title: string; connector: string; query?: string; path?: string; params: Record<string, { pattern: string }>; conditions: Condition[] };
export type AggregateDef =
  | { title: string; kind: "personal"; direction: "spend" | "income"; category: string; months: number; metric: "monthly_average" | "total"; buckets: number[] }
  | { title: string; kind: "company"; connector: string; query: string; buckets: number[]; min_group?: number };
export type ProfileDef = { title: string; attributes: { key: string; label: string; options: { id: string; label: string; hints?: string[] }[] }[] };
export type AppConfig = {
  candidate_sets?: Record<string, CandidateSet>;
  checks?: Record<string, CheckDef>;
  aggregates?: Record<string, AggregateDef>;
  profiles?: Record<string, ProfileDef>;
};

export const CATEGORIES = ["groceries", "eating_out", "transport", "housing", "utilities", "subscriptions", "shopping", "travel", "health", "other"] as const;
export const CONDITION_OPS = ["eq", "ne", "gt", "gte", "lt", "lte", "in", "not_in", "is_true", "is_false", "exists", "within_days", "older_than_days"];
const ID = /^[a-z0-9_-]{1,40}$/;
const CODE = /^[a-z0-9_]{1,40}$/;
const FIELD = /^[A-Za-z_][A-Za-z0-9_.]{0,60}$/;

export const defHash = (def: unknown) => sha256(canonical(def)).slice(0, 16);

const str = (v: unknown, max: number, what: string): string => {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw bad("invalid_config", `${what} must be text of at most ${max} characters`);
  return v.trim();
};
const ascending = (b: unknown, what: string): number[] => {
  if (!Array.isArray(b) || b.length < 2 || b.length > 7 || b.some((x) => typeof x !== "number" || !isFinite(x))) throw bad("invalid_config", `${what}: buckets must be 2 to 7 numbers`);
  for (let i = 1; i < b.length; i++) if (b[i] <= b[i - 1]) throw bad("invalid_config", `${what}: buckets must increase`);
  return b as number[];
};

/** Guard for SQL a company registers. Only single read statements are allowed; Relay always passes values as parameters. */
export function assertSafeSelect(sql: string, sampleOnly: boolean): void {
  const s = sql.trim();
  if (s.length > 1000 || !/^select\b/i.test(s) || /;|--|\/\*/.test(s)) throw bad("invalid_config", "query must be one SELECT statement without comments");
  if (/\b(insert|update|delete|drop|alter|create|grant|truncate|copy|call|do|set|pg_|information_schema)\b/i.test(s)) throw bad("invalid_config", "query may only read data");
  if (sampleOnly) {
    const targets = [...s.matchAll(/\b(?:from|join)\s+([A-Za-z_"][A-Za-z0-9_."]*)/gi)].map((m) => m[1].replace(/"/g, ""));
    if (!targets.length || targets.some((t) => !/^demo_(orders|customers)$/.test(t))) throw bad("invalid_config", "the sample connector can only read demo_orders and demo_customers");
  }
}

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
      try { new RegExp(pattern); } catch { throw bad("invalid_config", `check ${id}: pattern is not a valid expression`); }
      params[k] = { pattern };
    }
    if (Object.keys(params).length > 4) throw bad("invalid_config", `check ${id}: at most 4 parameters`);
    if (!Array.isArray(v?.conditions) || !v.conditions.length || v.conditions.length > 15) throw bad("invalid_config", `check ${id}: 1 to 15 conditions`);
    const conditions = v.conditions.map((cnd: any) => {
      if (!FIELD.test(cnd?.field ?? "") || !CONDITION_OPS.includes(cnd?.op) || !CODE.test(cnd?.fail ?? "")) throw bad("invalid_config", `check ${id}: each condition needs field, op and fail code`);
      if (["ok", "not_found"].includes(cnd.fail)) throw bad("invalid_config", `check ${id}: "ok" and "not_found" are reserved codes`);
      return { field: cnd.field, op: cnd.op, value: cnd.value, fail: cnd.fail };
    });
    const def: CheckDef = { title: str(v.title ?? id, 80, "title"), connector, params, conditions };
    if (typeof v.query === "string") { assertSafeSelect(v.query, connector === "sample"); def.query = v.query.trim(); }
    else if (typeof v.path === "string" && /^\/[A-Za-z0-9_\-./{}]{0,200}$/.test(v.path)) def.path = v.path;
    else throw bad("invalid_config", `check ${id}: needs a query (database) or a path (REST)`);
    return def;
  });

  out.aggregates = each("aggregates", (id, v) => {
    const title = str(v?.title ?? id, 80, "title");
    const buckets = ascending(v?.buckets, `aggregate ${id}`);
    if (v?.kind === "company") {
      const connector = str(v.connector, 60, `aggregate ${id}: connector`);
      const query = str(v.query, 1000, `aggregate ${id}: query`);
      assertSafeSelect(query, connector === "sample");
      return { title, kind: "company", connector, query, buckets, min_group: typeof v.min_group === "number" ? Math.max(1, Math.floor(v.min_group)) : 10 };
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

  for (const k of Object.keys(out) as (keyof AppConfig)[]) if (out[k] === undefined) delete out[k];
  return out;
}
