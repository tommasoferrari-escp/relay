import { describe, expect, it } from "vitest";
import { type AppConfig, assertSafeSelect, defHash, validateConfig } from "@/lib/config";
import { RelayError } from "@/lib/errors";

const invalid = (config: unknown) => { try { validateConfig(config); } catch (e) { return e instanceof RelayError && e.code === "invalid_config" && e.status === 400; } return false; };
const unsafe = (sql: string, sample: boolean) => { try { assertSafeSelect(sql, sample); } catch (e) { return e instanceof RelayError && e.code === "invalid_config"; } return false; };

const item = (i: number) => ({ id: `opt-${i}`, label: `Option ${i}`, description: "Text" });
const set = (n = 3) => ({ title: "List", items: Array.from({ length: n }, (_, i) => item(i + 1)) });
const cond = (fail = "too_old") => ({ field: "status", op: "eq", value: "delivered", fail });
const check = (over: Record<string, unknown> = {}) => ({ title: "Check", connector: "sample", query: "select status from demo_orders where order_id = $1", params: { order_id: { pattern: "NW-[0-9]{4}" } }, conditions: [cond()], ...over });
const total = (over: Record<string, unknown> = {}) => ({ title: "Total", kind: "personal", direction: "spend", category: "groceries", months: 3, metric: "monthly_average", buckets: [100, 200, 300], ...over });
const companyTotal = (over: Record<string, unknown> = {}) => ({ title: "Count", kind: "company", connector: "sample", query: "select count(*)::int as n from demo_customers where churn_risk = 'high'", buckets: [25, 50], ...over });
const form = (over: Record<string, unknown> = {}) => ({ title: "Form", attributes: [{ key: "diet", label: "Diet", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }], ...over });
const many = <T>(n: number, fn: (i: number) => T) => Array.from({ length: n }, (_, i) => fn(i));

describe("validateConfig", () => {
  it("accepts a well-formed config and returns only what it understands", () => {
    const clean = validateConfig({
      candidate_sets: { trips: { title: "  Trips  ", items: [{ ...item(1), extra: "dropped", score: 9 }, item(2), { id: "opt-3", label: "No description" }] } },
      checks: { refund: check() }, aggregates: { groceries: total(), risky: companyTotal({ min_group: 1 }) }, profiles: { basics: form() },
      grants: [{ subject: "x" }], origins: ["https://evil.example"], key_hash: "x", unknown_section: { a: 1 },
    });
    expect(Object.keys(clean).sort()).toEqual(["aggregates", "candidate_sets", "checks", "profiles"]);
    expect(clean.candidate_sets!.trips).toEqual({ title: "Trips", items: [item(1), item(2), { id: "opt-3", label: "No description", description: "" }] });
    expect(Object.keys(clean.checks!.refund).sort()).toEqual(["conditions", "connector", "params", "query", "title"]);
    expect((clean.aggregates!.risky as { min_group: number }).min_group).toBe(10); // small groups can never be asked for
    expect(validateConfig({})).toEqual({});
    // long descriptions are cut, not stored whole
    expect(validateConfig({ candidate_sets: { a: { title: "A", items: [{ ...item(1), description: "x".repeat(5000) }, item(2), item(3)] } } }).candidate_sets!.a.items[0].description).toHaveLength(300);
    // the same definition always has the same fingerprint, whatever the key order
    expect(defHash({ a: 1, b: [1, { c: 2, d: 3 }] })).toBe(defHash({ b: [1, { d: 3, c: 2 }], a: 1 }));
    expect(defHash(set(3))).not.toBe(defHash(set(4)));
  });
  it("rejects configs that are not an object of sections", () => {
    for (const c of [null, undefined, "x", 5, true, [], [{}]]) expect(invalid(c), JSON.stringify(c)).toBe(true);
    for (const section of ["candidate_sets", "checks", "aggregates", "profiles"]) for (const v of [null, [], "x", 5]) expect(invalid({ [section]: v }), `${section}=${JSON.stringify(v)}`).toBe(true);
    expect(invalid({ candidate_sets: Object.fromEntries(many(31, (i) => [`s${i}`, set()])) })).toBe(true);
    for (const id of ["Bad", "has space", "ünï", "a/b", "a.b", "", "x".repeat(41), "a;b", "<x>", "a'b"]) expect(invalid({ candidate_sets: { [id]: set() } }), id).toBe(true);
  });
  it("rejects malformed candidate sets", () => {
    const bad: unknown[] = [
      {}, { title: "x" }, { title: "x", items: "abc" }, set(2), set(21), { title: "", items: set().items }, { title: "x".repeat(81), items: set().items }, { title: 5, items: set().items },
      { title: "x", items: [item(1), item(1), item(2)] }, { title: "x", items: [item(1), item(2), { id: "Bad Id", label: "x" }] }, { title: "x", items: [item(1), item(2), { label: "no id" }] },
      { title: "x", items: [item(1), item(2), { id: "c" }] }, { title: "x", items: [item(1), item(2), { id: "c", label: "" }] }, { title: "x", items: [item(1), item(2), { id: "c", label: "x".repeat(81) }] },
      { title: "x", items: [item(1), item(2), { id: "c", label: { text: "x" } }] }, { title: "x", items: [item(1), item(2), null] }, { title: "x", items: [item(1), item(2), "c"] },
    ];
    for (const s of bad) expect(invalid({ candidate_sets: { x: s } }), JSON.stringify(s).slice(0, 80)).toBe(true);
  });
  it("rejects malformed checks", () => {
    const bad: Record<string, unknown>[] = [
      { connector: undefined }, { connector: "" }, { connector: "x".repeat(61) }, { connector: 5 },
      { params: { "bad name": { pattern: "x" } } }, { params: { "1x": { pattern: "x" } } }, { params: { ok: { pattern: "(" } } }, { params: { ok: { pattern: "[a-" } } }, { params: { ok: { pattern: "" } } },
      { params: { ok: { pattern: "a".repeat(121) } } }, { params: { ok: {} } }, { params: { ok: "NW-[0-9]{4}" } }, { params: { a: { pattern: "x" }, b: { pattern: "x" }, c: { pattern: "x" }, d: { pattern: "x" }, e: { pattern: "x" } } },
      { conditions: undefined }, { conditions: [] }, { conditions: "x" }, { conditions: many(16, () => cond()) }, { conditions: many(15, (i) => cond(`code_${i}`)) },
      { conditions: [{ ...cond(), field: "bad field" }] }, { conditions: [{ ...cond(), field: "" }] }, { conditions: [{ ...cond(), field: "a;drop" }] }, { conditions: [{ ...cond(), op: "like" }] }, { conditions: [{ ...cond(), op: undefined }] },
      { conditions: [{ ...cond(), op: "regex" }] }, { conditions: [cond("Not A Code")] }, { conditions: [cond("")] }, { conditions: [cond("x".repeat(41))] }, { conditions: [cond("has-dash")] }, { conditions: [cond("ok")] }, { conditions: [cond("not_found")] },
      { conditions: [{ field: "status", op: "eq" }] }, { conditions: [null] },
      { query: undefined }, { query: undefined, path: "orders/1" }, { query: undefined, path: "https://evil.example/x" }, { query: undefined, path: "/orders?id={id}" },
      { query: undefined, path: "/orders/{id}#x" }, { query: undefined, path: "/a b" }, { query: undefined, path: `/${"a".repeat(201)}` }, { query: undefined, path: 5 }, { query: 5 }, { title: "x".repeat(81) },
    ];
    for (const over of bad) expect(invalid({ checks: { x: check(over) } }), JSON.stringify(over).slice(0, 90)).toBe(true);
    // at the limits it is still accepted: 15 conditions sharing 14 codes, 4 parameters, a REST path
    expect(invalid({ checks: { x: check({ conditions: many(15, (i) => cond(`code_${Math.min(i, 13)}`)) }) } })).toBe(false);
    expect(invalid({ checks: { x: check({ connector: "con_abc", query: undefined, path: "/orders/{order_id}/status" }) } })).toBe(false);
  });
  it("rejects parameter patterns that can take forever to evaluate", () => {
    // An agent supplies the value and Relay runs the pattern on its own server, so a pattern with nested repetition is unsafe to register.
    expect(invalid({ checks: { x: check({ params: { order_id: { pattern: "(a+)+$" } } }) } })).toBe(true);
  });
  it("rejects malformed totals", () => {
    const bad: Record<string, unknown>[] = [
      { buckets: undefined }, { buckets: [] }, { buckets: [100] }, { buckets: [1, 2, 3, 4, 5, 6, 7, 8] }, { buckets: [300, 200, 100] }, { buckets: [100, 100] }, { buckets: [100, "200"] }, { buckets: [100, NaN] },
      { buckets: [100, Infinity] }, { buckets: [100, null] }, { buckets: "100,200" }, { buckets: { 0: 1, 1: 2 } },
      { direction: "both" }, { direction: undefined }, { category: "gambling" }, { category: undefined }, { category: "income" }, { months: 2 }, { months: 0 }, { months: 24 }, { months: "3" }, { title: "" }, { title: "x".repeat(81) },
    ];
    for (const over of bad) expect(invalid({ aggregates: { x: total(over) } }), JSON.stringify(over)).toBe(true);
    const badCompany: Record<string, unknown>[] = [
      { connector: undefined }, { connector: "" }, { query: undefined }, { query: "" }, { query: "x".repeat(1001) }, { buckets: [2, 1] },
      { query: "select sum(total) from demo_orders" }, { query: "select total from demo_orders where order_id = 'NW-1001'" }, { query: "select max(monthly_spend) from demo_customers" },
      { query: "select email from demo_customers where customer_id = 'C-1000'" }, { query: "select count(*) from apps" }, { query: "delete from demo_customers" },
    ];
    for (const over of badCompany) expect(invalid({ aggregates: { x: companyTotal(over) } }), JSON.stringify(over).slice(0, 90)).toBe(true);
    // a metric that is not "total" falls back to the average, and unknown fields are dropped
    const clean = validateConfig({ aggregates: { x: total({ metric: "median", query: "select 1", connector: "sample" }) } }).aggregates!.x;
    expect(clean).toEqual({ title: "Total", kind: "personal", direction: "spend", category: "groceries", months: 3, metric: "monthly_average", buckets: [100, 200, 300] });
  });
  it("rejects malformed profile forms", () => {
    const opt = (id: string) => ({ id, label: id.toUpperCase() });
    const attr = (over: Record<string, unknown> = {}) => ({ key: "diet", label: "Diet", options: [opt("a"), opt("b")], ...over });
    const bad: Record<string, unknown>[] = [
      { attributes: undefined }, { attributes: [] }, { attributes: "x" }, { attributes: many(9, (i) => attr({ key: `k${i}` })) }, { attributes: [attr(), attr()] }, { attributes: [attr({ key: "Bad Key" })] }, { attributes: [attr({ key: undefined })] },
      { attributes: [attr({ label: "" })] }, { attributes: [attr({ label: "x".repeat(61) })] }, { attributes: [attr({ options: undefined })] }, { attributes: [attr({ options: [opt("a")] })] }, { attributes: [attr({ options: many(13, (i) => opt(`o${i}`)) })] },
      { attributes: [attr({ options: [opt("a"), opt("a")] })] }, { attributes: [attr({ options: [opt("a"), opt("Bad Id")] })] }, { attributes: [attr({ options: [opt("a"), { id: "b" }] })] }, { attributes: [attr({ options: [opt("a"), { id: "b", label: "x".repeat(61) }] })] },
      { attributes: [attr({ options: [opt("a"), null] })] }, { attributes: [null] }, { title: "" },
    ];
    for (const over of bad) expect(invalid({ profiles: { x: form(over) } }), JSON.stringify(over).slice(0, 90)).toBe(true);
    // hints are lower-cased, cut to 40 characters and to 12 per option; anything that is not text is dropped
    const hints = validateConfig({ profiles: { x: form({ attributes: [attr({ options: [{ ...opt("a"), hints: ["Veggie", 5, null, "X".repeat(100), ...many(20, (i) => `h${i}`)] }, opt("b")] })] }) } }).profiles!.x.attributes[0].options[0].hints!;
    expect(hints).toHaveLength(12);
    expect(hints[0]).toBe("veggie");
    expect(hints[1]).toBe("x".repeat(40));
  });
});

describe("assertSafeSelect", () => {
  const good = ["select status, delivered_at, final_sale from demo_orders where order_id = $1", "SELECT total FROM demo_orders WHERE order_id = $1", "select count(*)::int as n from demo_customers where churn_risk = 'high'",
    "  select status\n  from demo_orders\n  where order_id = $1 and status <> 'cancelled'  ", "select status from demo_orders"];
  it("accepts single reads of the sample tables", () => {
    for (const sql of good) { expect(unsafe(sql, true), sql).toBe(false); expect(unsafe(sql, false), sql).toBe(false); }
    expect(unsafe("select o.status from orders o join customers c on c.id = o.customer_id where o.id = $1", false)).toBe(false); // a company's own database may join its own tables
  });
  it("rejects anything that is not one plain SELECT, on every connector", () => {
    const bad = [
      "", "   ", "status from demo_orders", "delete from demo_orders", "update demo_orders set status = 'x'", "insert into demo_orders (order_id) values ('x')", "drop table demo_orders", "truncate demo_orders",
      "alter table demo_orders add column x text", "create table x (a int)", "grant all on demo_orders to public", "copy demo_orders to stdout", "call something()", "do $$ begin end $$", "set role postgres",
      "with x as (select 1) select * from x", "explain select status from demo_orders", "show all", "table demo_orders", "values (1)", "vacuum", "begin",
      // more than one statement
      "select status from demo_orders; drop table demo_orders", "select status from demo_orders where order_id = $1;", "select 1; select 2",
      // comments
      "select status from demo_orders -- where order_id = $1", "select /* hidden */ status from demo_orders", "select status from demo_orders /* x", "select status from demo_orders where order_id = '--'",
      // a SELECT that writes or takes locks
      "select * into orders_copy from demo_orders", "select status from demo_orders for update", "select status from demo_orders where order_id = $1 for share lock",
      // catalogue and server internals
      "select * from pg_catalog.pg_tables", "select * from pg_shadow", "select * from information_schema.tables", "select pg_sleep(60) from demo_orders", "select current_setting('server_version') from demo_orders",
      "select set_config('search_path', 'x', false) from demo_orders",
      // too long
      `select status from demo_orders where order_id = '${"x".repeat(1000)}'`,
    ];
    for (const sql of bad) for (const sample of [true, false]) expect(unsafe(sql, sample), `${sample ? "sample" : "own db"}: ${sql.slice(0, 70)}`).toBe(true);
  });
  it("on the sample connector, rejects every read that is not one of the two demo tables", () => {
    const bad = [
      "select * from apps", "select key_hash from apps where id = $1", "select email, pw_hash from accounts", "select detail from events", "select enc from connections", "select * from grants", "select * from link_tokens",
      "select * from subjects", "select * from ledger", "select * from answers", "select * from public.apps", "select * from public.demo_orders", 'select * from "apps"', "select * from demo_orders_archive", "select * from demo_ordersx",
      "select * from xdemo_orders", "select 1", "select now()", "select count(*)",
      // a demo table together with another one
      "select * from demo_orders, apps", "select a.key_hash from demo_orders o, apps a", "select * from demo_orders join apps on true", "select * from demo_orders o left join accounts a on a.id = o.order_id",
      "select * from demo_orders natural join apps", "select * from demo_orders cross join apps", "select order_id from demo_orders union select id from apps", "select order_id from demo_orders union all select key_hash from apps",
      "select order_id from demo_orders except select id from apps", "select (select count(*) from apps) from demo_orders", "select * from demo_orders where exists (select 1 from accounts)",
      "select * from demo_orders where order_id in (select id from apps)", "select count(*) from demo_customers where name in (select name from accounts)", "select * from (select * from apps) x",
      "select * from demo_orders o where o.order_id = $1", "select * from demo_orders order by (select count(*) from apps)", "select * from demo_orders limit (select count(*) from apps)",
    ];
    for (const sql of bad) expect(unsafe(sql, true), sql).toBe(true);
    // and the same through a full config, for both places a query can be registered
    expect(invalid({ checks: { x: check({ query: "select key_hash from apps where id = $1" }) } })).toBe(true);
    expect(invalid({ checks: { x: check({ query: "select o.status from demo_orders o, apps a where o.order_id = $1" }) } })).toBe(true);
    expect(invalid({ aggregates: { x: companyTotal({ query: "select count(*) from demo_customers, accounts" }) } })).toBe(true);
    expect(invalid({ aggregates: { x: companyTotal({ query: "select count(*) from subjects" }) } })).toBe(true);
    const ok: AppConfig = validateConfig({ checks: { x: check() }, aggregates: { x: companyTotal() } });
    expect(ok.checks!.x.query).toBe("select status from demo_orders where order_id = $1");
  });
});
