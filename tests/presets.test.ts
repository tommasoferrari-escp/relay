import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addConnection, createPolicyGrant, ownerOfApp, setConfig } from "@/lib/apps";
import { validateConfig } from "@/lib/config";
import { runOperation } from "@/lib/engine";
import { assertPublicHostname } from "@/lib/net";
import { validateCompanySecret } from "@/lib/sources/company";
import { PRESETS } from "@/lib/sources/preset-list";
import { type Preset, type PresetObject, objectFor, presetRecord, presetToolCount, readTimes, validatePresetSecret } from "@/lib/sources/presets";
import { fresh, makeApp } from "./helpers";

/**
 * Tool presets, run against stand-ins. A stand-in answers in the shape the preset says the tool uses, so these tests prove
 * the engine does what each preset describes: the right host, the key in the right header, one record out of the right
 * envelope. They do not prove a preset matches the real tool; `proof` on each preset records that separately.
 */
type Call = { url: URL; method: string; headers: Record<string, string>; body: string };
const calls: Call[] = [];
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
function serve(handler: (c: Call) => Response | undefined) {
  calls.length = 0;
  vi.stubGlobal("fetch", async (input: unknown, init: RequestInit = {}) => {
    const c: Call = { url: new URL(String(input)), method: init.method ?? "GET", headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v])), body: typeof init.body === "string" ? init.body : "" };
    calls.push(c);
    const r = handler(c);
    if (!r) throw new Error(`unexpected call to ${c.url}`);
    return r;
  });
}
const code = (p: Promise<unknown>) => p.then(() => "no error", (e) => e.code);
const TOKEN = "key-" + "k".repeat(28);
const USER = "agent@acme-shop.com";
const secretFor = (p: Preset) => validatePresetSecret({ preset: p.id, token: TOKEN, user: p.user ? USER : undefined, account: p.account ? "acme" : undefined });
const hostFor = (p: Preset) => p.host.replace("{account}", "acme");
/** A check path for an object: fixed ids for every slot but the last, which is the check's parameter. */
function pathsFor(o: PresetObject): { registered: string; filled: string } {
  const slots = o.path.match(/\{[^}]+\}/g) ?? [];
  let i = 0;
  const registered = o.path.replace(/\{[^}]+\}/g, () => (++i === slots.length ? "{record_id}" : `fixed${i}`));
  return { registered, filled: registered.replace("{record_id}", "rec_42") };
}
/** The body a tool would send for one record, wrapped the way the preset says. */
function bodyFor(o: PresetObject, fields: Record<string, unknown>): unknown {
  const record = o.lift ? { id: "rec_42", [o.lift]: fields } : { id: "rec_42", ...fields };
  return (o.at ?? "").split(".").filter(Boolean).reduceRight<unknown>((inner, key) => (/^\d+$/.test(key) ? [inner] : { [key]: inner }), record);
}
const tokenReply = (p: Preset, c: Call) => (p.exchange && c.url.pathname === p.exchange.path ? reply({ access_token: "short-lived-token", token_type: "Bearer", expires_in: 3600 }) : undefined);

beforeEach(fresh);
afterEach(() => vi.unstubAllGlobals());

describe("The preset list", () => {
  it("has at least fifty tools, each with one id, a public https host and a link to its API reference", () => {
    expect(presetToolCount()).toBe(50);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) {
      expect(p.id).toMatch(/^[a-z0-9-]{2,30}$/);
      expect(() => assertPublicHostname(hostFor(p))).not.toThrow();
      expect(p.docs).toMatch(/^https:\/\//);
      if (p.spec) expect(p.spec).toMatch(/^https:\/\//);
      expect(p.auth.length).toBeGreaterThan(0);
      expect(p.auth.some((h) => h.value.includes("{token}")) || !!p.exchange).toBe(true);
      expect(!!p.account).toBe(p.host.includes("{account}"));
      expect(p.auth.some((h) => h.value.includes("{user}")) || !!p.exchange).toBe(!!p.user);
      for (const name of [...p.auth.map((h) => h.name), ...Object.keys(p.headers ?? {})]) expect(name).toBe(name.toLowerCase());
    }
  });

  it("gives every object a path a check can register, and finds it again from that path", () => {
    for (const p of PRESETS) {
      expect(p.objects.length).toBeGreaterThan(0);
      for (const o of p.objects) {
        const { registered } = pathsFor(o);
        expect(() => validateConfig({ checks: { c: { connector: "con_x", path: registered, params: { record_id: { pattern: "[a-z0-9_]{1,20}" } }, conditions: [{ field: "status", op: "exists", fail: "none" }] } } })).not.toThrow();
        expect(objectFor(p, registered)).toBe(o);
      }
    }
  });
});

describe("Every preset, against a stand-in", () => {
  for (const p of PRESETS) {
    for (const o of p.objects) {
      it(`${p.name}: ${o.path}`, async () => {
        const secret = secretFor(p);
        const { registered, filled } = pathsFor(o);
        serve((c) => tokenReply(p, c) ?? reply(bodyFor(o, { status: "active", owner: "Jane Doe" })));
        const record = await presetRecord(secret, registered, filled, ["status"]);
        expect(record?.status).toBe("active");

        const call = calls[calls.length - 1];
        expect(call.url.protocol).toBe("https:");
        expect(call.url.hostname).toBe(hostFor(p));
        expect(call.url.pathname).toBe((p.prefix ?? "") + (o.graphql ? o.graphql.path : filled));
        expect(call.method).toBe(o.graphql ? "POST" : "GET");
        for (const h of p.auth) {
          const sent = call.headers[h.name];
          expect(sent).toBeTruthy();
          expect(sent).not.toContain("{");
          const carried = p.exchange ? "short-lived-token" : TOKEN;
          expect(h.basic ? Buffer.from(sent.replace(/^Basic /, ""), "base64").toString() : sent).toContain(h.value.includes("{token}") ? carried : USER);
        }
        for (const [k, v] of Object.entries(p.headers ?? {})) expect(call.headers[k]).toBe(v);
        if (p.exchange) expect(calls).toHaveLength(2);

        serve((c) => tokenReply(p, c) ?? reply({ error: "not found" }, 404));
        expect(await presetRecord(secret, registered, filled, ["status"])).toBeNull();
        serve((c) => tokenReply(p, c) ?? reply({ error: "bad key" }, 401));
        expect(await code(presetRecord(secret, registered, filled, ["status"]))).toBe("source_unavailable");
      });
    }
  }
});

describe("Presets through a check", () => {
  async function company(secret: Record<string, unknown>, check: Record<string, unknown>) {
    const { app } = await makeApp("company");
    const con = await addConnection(ownerOfApp(app.id), "company_preset", "Tool", JSON.stringify(validateCompanySecret({ type: "preset", token: TOKEN, ...secret })));
    app.config = await setConfig(app.id, validateConfig({ checks: { ask: { title: "Ask", connector: con.id, ...check } } }));
    const grant = await createPolicyGrant(app, { label: "agent", operations: ["check"], checks: ["ask"], days: 30 });
    return (params: Record<string, string>) => runOperation({ app, grantId: grant.id, operation: "check", input: { check: "ask", params }, channel: "mcp" });
  }
  const ID = { id: { pattern: "[A-Za-z0-9_-]{1,40}" } };
  const DAY = 86_400_000;

  it("Zendesk: answers yes or no about one ticket, with the agent's email and token as Basic auth", async () => {
    const ask = await company({ preset: "zendesk", account: "acme", user: USER }, { path: "/tickets/{id}", params: ID, conditions: [{ field: "status", op: "in", value: ["solved", "closed"], fail: "still_open" }] });
    serve((c) => (c.url.hostname === "acme.zendesk.com" ? reply({ ticket: { id: 35436, status: c.url.pathname.endsWith("/1") ? "solved" : "open", subject: "Refund for Jane Doe" } }) : undefined));
    const yes = await ask({ id: "1" });
    expect(yes.result).toEqual({ answer: true, reason: "ok" });
    expect((await ask({ id: "2" })).result).toEqual({ answer: false, reason: "still_open" });
    expect(JSON.stringify(yes)).not.toContain("Jane");
    expect(calls[0].url.pathname).toBe("/api/v2/tickets/1");
    expect(Buffer.from(calls[0].headers.authorization.slice(6), "base64").toString()).toBe(`${USER}/token:${TOKEN}`);
  });

  it("turns exactly the time fields the tools' own descriptions list as unix seconds", () => {
    const seconds = (id: string) => PRESETS.find((p) => p.id === id)!.seconds!;
    // Chargebee marks these as unix-time on subscriptions, customers and invoices; billing_date is a day of the month.
    for (const k of ["created_at", "current_term_end", "trial_start", "start_date", "pause_date", "resume_date", "due_since", "apply_till", "date", "due_date", "expected_payment_date", "txn_date", "cn_date", "date_from", "date_to", "vat_number_validated_time"]) expect(seconds("chargebee").test(k), k).toBe(true);
    for (const k of ["billing_date", "due_invoices_count", "resource_version", "net_term_days", "amount_to_collect"]) expect(seconds("chargebee").test(k), k).toBe(false);
    for (const k of ["created_at", "waiting_since", "due_at"]) expect(seconds("front").test(k), k).toBe(true);
    expect(seconds("zendesk").test("generated_timestamp")).toBe(true);
    expect(seconds("zendesk").test("created_at")).toBe(false);
  });

  it("Chargebee: reads times given in seconds, so date conditions work", async () => {
    const ask = await company({ preset: "chargebee", account: "acme" }, { path: "/subscriptions/{id}", params: ID, conditions: [{ field: "status", op: "eq", value: "active", fail: "not_active" }, { field: "created_at", op: "older_than_days", value: 30, fail: "too_new" }] });
    const created = (ago: number) => Math.floor((Date.now() - ago * DAY) / 1000);
    serve((c) => reply({ subscription: { id: "s", status: "active", created_at: created(c.url.pathname.endsWith("/old") ? 90 : 2) }, customer: { email: "jane@example.com" } }));
    expect((await ask({ id: "old" })).result).toEqual({ answer: true, reason: "ok" });
    expect((await ask({ id: "new" })).result).toEqual({ answer: false, reason: "too_new" });
    expect(Buffer.from(calls[0].headers.authorization.slice(6), "base64").toString()).toBe(`${TOKEN}:`);
  });

  it("ClickUp: reads times given as text in milliseconds", async () => {
    const ask = await company({ preset: "clickup" }, { path: "/task/{id}", params: ID, conditions: [{ field: "date_closed", op: "within_days", value: 7, fail: "not_closed_this_week" }] });
    serve(() => reply({ id: "9hz", status: { status: "complete" }, date_closed: String(Date.now() - 2 * DAY) }));
    expect((await ask({ id: "9hz" })).result).toEqual({ answer: true, reason: "ok" });
    expect(calls[0].headers.authorization).toBe(TOKEN);
  });

  it("Jira, BambooHR and Asana: ask the tool only for the fields the check names", async () => {
    const jira = await company({ preset: "jira", account: "acme", user: USER }, { path: "/issue/{id}", params: ID, conditions: [{ field: "status.name", op: "eq", value: "Done", fail: "not_done" }, { field: "fields.resolution.name", op: "exists", fail: "unresolved" }] });
    serve(() => reply({ id: "10001", key: "SHOP-7", fields: { status: { name: "Done" }, resolution: { name: "Fixed" } } }));
    expect((await jira({ id: "SHOP-7" })).result).toEqual({ answer: true, reason: "ok" });
    expect(calls[0].url.pathname).toBe("/rest/api/3/issue/SHOP-7");
    expect(calls[0].url.searchParams.get("fields")).toBe("status,resolution");

    const bamboo = await company({ preset: "bamboohr", account: "acme" }, { path: "/employees/{id}", params: ID, conditions: [{ field: "status", op: "eq", value: "Active", fail: "not_employed" }] });
    serve(() => reply({ id: "123", status: "Active" }));
    expect((await bamboo({ id: "123" })).result).toEqual({ answer: true, reason: "ok" });
    expect(calls[0].url.searchParams.get("fields")).toBe("status");

    const asana = await company({ preset: "asana" }, { path: "/tasks/{id}", params: ID, conditions: [{ field: "completed", op: "is_true", fail: "open" }, { field: "assignee.name", op: "exists", fail: "unassigned" }] });
    serve(() => reply({ data: { gid: "1", completed: true, assignee: { name: "Jane Doe" } } }));
    expect((await asana({ id: "1" })).result).toEqual({ answer: true, reason: "ok" });
    expect(calls[0].url.searchParams.get("opt_fields")).toBe("completed,assignee.name");
  });

  it("sevDesk and GoCardless: know each tool's own way of saying there is no such record", async () => {
    const sev = await company({ preset: "sevdesk" }, { path: "/Invoice/{id}", params: ID, conditions: [{ field: "status", op: "eq", value: "1000", fail: "not_paid" }] });
    serve((c) => (c.url.pathname.endsWith("/1") ? reply({ objects: [{ id: "1", status: "1000" }] }) : c.url.pathname.endsWith("/2") ? reply({ objects: [] }) : reply({ error: { message: "Invoice was not found" } }, 400)));
    expect((await sev({ id: "1" })).result).toEqual({ answer: true, reason: "ok" });
    expect((await sev({ id: "2" })).result).toEqual({ answer: false, reason: "not_found" });
    expect((await sev({ id: "3" })).result).toEqual({ answer: false, reason: "not_found" });
    expect(calls[0].headers.authorization).toBe(TOKEN);

    const gc = await company({ preset: "gocardless" }, { path: "/customers/{id}", params: ID, conditions: [{ field: "email", op: "exists", fail: "no_email" }] });
    serve(() => reply({ error: { type: "invalid_api_usage", errors: [{ reason: "customer_removed" }] } }, 410));
    expect((await gc({ id: "CU123" })).result).toEqual({ answer: false, reason: "not_found" });
    expect(calls[0].headers["gocardless-version"]).toBe("2015-07-06");
  });

  it("PayPal: swaps the client id and secret for a short-lived token, then reads one order", async () => {
    const ask = await company({ preset: "paypal", user: "client-id-123" }, { path: "/v2/checkout/orders/{id}", params: ID, conditions: [{ field: "status", op: "eq", value: "COMPLETED", fail: "not_completed" }] });
    serve((c) => (c.url.pathname === "/v1/oauth2/token" ? reply({ access_token: "A21AAF-short", token_type: "Bearer", expires_in: 31668 }) : reply({ id: "5O190127TN364715T", status: "COMPLETED", payer: { name: { given_name: "Jane" } } })));
    const out = await ask({ id: "5O190127TN364715T" });
    expect(out.result).toEqual({ answer: true, reason: "ok" });
    expect(JSON.stringify(out)).not.toContain("Jane");
    expect(calls.map((c) => `${c.method} ${c.url.hostname}${c.url.pathname}`)).toEqual(["POST api-m.paypal.com/v1/oauth2/token", "GET api-m.paypal.com/v2/checkout/orders/5O190127TN364715T"]);
    expect(Buffer.from(calls[0].headers.authorization.slice(6), "base64").toString()).toBe(`client-id-123:${TOKEN}`);
    expect(calls[0].body).toBe("grant_type=client_credentials");
    expect(calls[1].headers.authorization).toBe("Bearer A21AAF-short");
    serve(() => reply({ error: "invalid_client" }, 401));
    expect(await code(ask({ id: "OTHER1" }))).toBe("source_unavailable");
    expect(calls).toHaveLength(1);
  });

  it("Personio: sends the client id and secret in the form, as its token address expects", async () => {
    const ask = await company({ preset: "personio", user: "papi-client" }, { path: "/v2/persons/{id}", params: ID, conditions: [{ field: "status", op: "eq", value: "ACTIVE", fail: "not_active" }] });
    serve((c) => (c.url.pathname === "/v2/auth/token" ? reply({ access_token: "papi-short", token_type: "Bearer", expires_in: 86400 }) : reply({ id: "3003", status: "ACTIVE" })));
    expect((await ask({ id: "3003" })).result).toEqual({ answer: true, reason: "ok" });
    expect(Object.fromEntries(new URLSearchParams(calls[0].body))).toEqual({ grant_type: "client_credentials", client_id: "papi-client", client_secret: TOKEN });
    expect(calls[0].headers.authorization).toBeUndefined();
  });

  it("Shopify: asks one fixed question about one order, and a missing order is no record", async () => {
    const ask = await company({ preset: "shopify", account: "acme-shop" }, { path: "/orders/{id}", params: { id: { pattern: "[0-9]{1,20}" } }, conditions: [{ field: "displayFinancialStatus", op: "eq", value: "PAID", fail: "not_paid" }, { field: "cancelledAt", op: "is_false", fail: "cancelled" }] });
    serve((c) => reply({ data: { order: JSON.parse(c.body).variables.id.endsWith("/1") ? { id: "gid://shopify/Order/1", displayFinancialStatus: "PAID", cancelledAt: null } : null } }));
    expect((await ask({ id: "1" })).result).toEqual({ answer: true, reason: "ok" });
    expect((await ask({ id: "2" })).result).toEqual({ answer: false, reason: "not_found" });
    expect(calls[0].url.href).toBe("https://acme-shop.myshopify.com/admin/api/2026-10/graphql.json");
    expect(calls[0].headers["x-shopify-access-token"]).toBe(TOKEN);
    const sent = JSON.parse(calls[0].body);
    expect(sent.variables).toEqual({ id: "gid://shopify/Order/1" });
    expect(sent.query).not.toContain("customer");
  });

  it("Airtable and Kustomer: offer nested fields at the top, and keep fixed ids in the path", async () => {
    const air = await company({ preset: "airtable" }, { path: "/appAbc123/tblOrders/{id}", params: ID, conditions: [{ field: "Status", op: "eq", value: "Shipped", fail: "not_shipped" }] });
    serve(() => reply({ id: "rec1", createdTime: "2026-01-01T00:00:00.000Z", fields: { Status: "Shipped", Customer: "Jane Doe" } }));
    expect((await air({ id: "rec1" })).result).toEqual({ answer: true, reason: "ok" });
    expect(calls[0].url.pathname).toBe("/v0/appAbc123/tblOrders/rec1");

    const kus = await company({ preset: "kustomer", account: "acme" }, { path: "/v1/conversations/{id}", params: ID, conditions: [{ field: "attributes.status", op: "eq", value: "done", fail: "not_done" }, { field: "status", op: "eq", value: "done", fail: "not_done" }] });
    serve(() => reply({ data: { type: "conversation", id: "5f8e", attributes: { status: "done" } } }));
    expect((await kus({ id: "5f8e" })).result).toEqual({ answer: true, reason: "ok" });
    expect(calls[0].url.hostname).toBe("acme.api.kustomerapp.com");
  });

  it("reads only the records a preset lists, and nothing a parameter tries to reach", async () => {
    const list = await company({ preset: "mollie" }, { path: "/payments", params: {}, conditions: [{ field: "count", op: "gt", value: 0, fail: "none" }] });
    serve(() => reply({ count: 3 }));
    expect(await code(list({}))).toBe("connector_mismatch");
    const other = await company({ preset: "mollie" }, { path: "/refunds/{id}", params: ID, conditions: [{ field: "status", op: "exists", fail: "none" }] });
    expect(await code(other({ id: "re_1" }))).toBe("connector_mismatch");
    const one = await company({ preset: "mollie" }, { path: "/payments/{id}", params: { id: { pattern: "[A-Za-z0-9_./-]{1,40}" } }, conditions: [{ field: "status", op: "eq", value: "paid", fail: "not_paid" }] });
    expect(await code(one({ id: ".." }))).toBe("invalid_params");
    expect(calls).toHaveLength(0);
    serve(() => reply({ id: "tr_1", status: "paid" }));
    await one({ id: "tr_1/../../methods" });
    expect(calls[0].url.pathname).toBe("/v2/payments/tr_1%2F..%2F..%2Fmethods");
    expect(calls[0].headers.authorization).toBe(`Bearer ${TOKEN}`);
  });

  it("refuses a key or account name that could change where the request goes or what it carries", () => {
    const bad = (input: Record<string, unknown>) => expect(() => validateCompanySecret({ type: "preset", token: TOKEN, ...input })).toThrow();
    bad({ preset: "no-such-tool" });
    bad({ preset: "mollie", token: "short" });
    bad({ preset: "mollie", token: "key with spaces 0000000000" });
    bad({ preset: "mollie", token: "key\r\nx-injected: 1" + "0".repeat(20) });
    bad({ preset: "zendesk", account: "acme", user: "" });
    bad({ preset: "zendesk", user: USER });
    for (const account of ["evil.com/x", "acme.evil", "acme@evil", "-acme", "acme/", "a b", "127.0.0.1", ""]) bad({ preset: "zendesk", user: USER, account });
    expect(validateCompanySecret({ type: "preset", preset: "zendesk", token: TOKEN, user: USER, account: "ACME-Shop" })).toMatchObject({ account: "acme-shop" });
    expect(validateCompanySecret({ type: "preset", preset: "mollie", token: TOKEN, account: "ignored", user: "ignored" })).toEqual({ type: "preset", preset: "mollie", token: TOKEN });
  });

  it("sends a key exactly as it was given, whatever characters it has", async () => {
    const odd = "sk$&-$'-{user}-$1-" + "z".repeat(12);
    const ask = await company({ preset: "zendesk", account: "acme", user: USER, token: odd }, { path: "/users/{id}", params: ID, conditions: [{ field: "suspended", op: "is_false", fail: "suspended" }] });
    serve(() => reply({ user: { id: 1, suspended: false } }));
    expect((await ask({ id: "1" })).result).toEqual({ answer: true, reason: "ok" });
    expect(Buffer.from(calls[0].headers.authorization.slice(6), "base64").toString()).toBe(`${USER}/token:${odd}`);
  });

  it("turns times into milliseconds only on the named fields", () => {
    expect(readTimes({ created_at: 1_700_000_000, amount: 1_700_000_000, nested: [{ updated_at: 1_700_000_001 }], already_at: 1_700_000_000_000 }, /_at$/)).toEqual({ created_at: 1_700_000_000_000, amount: 1_700_000_000, nested: [{ updated_at: 1_700_000_001_000 }], already_at: 1_700_000_000_000 });
    expect(readTimes({ due_date: "1700000000000", name: "1700000000000", date_note: "soon" }, undefined, /^due_date$|^date_/)).toEqual({ due_date: 1_700_000_000_000, name: "1700000000000", date_note: "soon" });
  });
});
