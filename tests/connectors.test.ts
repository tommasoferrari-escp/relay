import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addConnection, createPolicyGrant, ownerOfApp, ownerOfSubject, readConnections } from "@/lib/apps";
import { validateConfig } from "@/lib/config";
import { addSource, approve, finishLive, startLive } from "@/lib/connect";
import { runOperation } from "@/lib/engine";
import { bankJwt } from "@/lib/sources/bank";
import { busyFor } from "@/lib/sources/calendar";
import { lookupRecord, testCompanySecret, validateCompanySecret } from "@/lib/sources/company";
import { githubSummary } from "@/lib/sources/github";
import { major, stripeTimes } from "@/lib/sources/stripe";
import { fresh, link, makeApp } from "./helpers";

/**
 * Connectors to outside services, run against stand-ins. Each stand-in answers in the shape the provider documents;
 * none of these tests reaches a real service. What is checked: the right address and credentials are used, the data is
 * reduced as promised, and nothing but the contract's answer comes out.
 */
type Call = { url: URL; method: string; headers: Record<string, string>; body: string };
const calls: Call[] = [];
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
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
const DEVICE = "device-1";
const DAY = 86_400_000;
const day = (ago: number) => new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);
const stateOf = (url: string, at = "state") => new URL(url).searchParams.get(at)!;

let publicKey: string;
beforeAll(() => {
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
  publicKey = pair.publicKey;
  Object.assign(process.env, { MICROSOFT_CLIENT_ID: "ms-client", MICROSOFT_CLIENT_SECRET: "ms-secret", GITHUB_CLIENT_ID: "gh-client", GITHUB_CLIENT_SECRET: "gh-secret", ENABLE_BANKING_APP_ID: "eb-app", ENABLE_BANKING_PRIVATE_KEY: Buffer.from(pair.privateKey).toString("base64") });
});
beforeEach(fresh);
afterEach(() => vi.unstubAllGlobals());

const INCOME = { revenue: { title: "Monthly revenue", kind: "personal" as const, direction: "income" as const, category: "all", months: 3, metric: "monthly_average" as const, buckets: [1000, 5000, 20000] } };
const GROCERIES = { food: { title: "Groceries a month", kind: "personal" as const, direction: "spend" as const, category: "groceries", months: 3, metric: "monthly_average" as const, buckets: [100, 300, 600] } };

describe("Stripe, connected by a person", () => {
  const KEY = "rk_test_" + "a".repeat(24);
  const tx = (id: string, amount: number, reporting_category: string, ago: number) => ({ id, amount, currency: "eur", created: Math.floor((Date.now() - ago * DAY) / 1000), reporting_category, description: "Invoice for Jane Doe", source: "ch_secret" });
  const stripe = (pages: unknown[][]) => (c: Call) => {
    if (c.url.hostname !== "api.stripe.com" || c.url.pathname !== "/v1/balance_transactions") return undefined;
    if (c.url.searchParams.get("limit") === "1") return reply({ data: [], has_more: false });
    const after = c.url.searchParams.get("starting_after");
    const i = after ? pages.findIndex((p) => (p[p.length - 1] as { id: string }).id === after) + 1 : 0;
    return reply({ object: "list", data: pages[i], has_more: i < pages.length - 1 });
  };

  it("answers a revenue range from daily net totals, and nothing else", async () => {
    const { app } = await makeApp("personal", { aggregates: INCOME, sources: ["stripe"] });
    const lt = await link(app, ["aggregate"], { aggregates: ["revenue"] });
    serve(stripe([[tx("txn_1", 300_000, "charge", 5), tx("txn_2", 600_000, "charge", 20)], [tx("txn_3", -50_000, "refund", 20), tx("txn_4", -800_000, "payout", 10), tx("txn_5", -2_900, "fee", 5)]]));
    await addSource(lt.link_token, { kind: "stripe_key", key: KEY }, DEVICE);
    const { grant_id } = await approve(lt.link_token, { days: 30 }, DEVICE);
    const out = await runOperation({ app, grantId: grant_id, operation: "aggregate", input: { aggregate: "revenue" }, channel: "api" });
    // 3,000 + 6,000 - 500 = 8,500 over three months. Payouts and fees are not revenue.
    expect(out.result).toEqual({ bucket: 1, from: 1000, to: 5000 });
    expect(JSON.stringify(out)).not.toMatch(/Jane|ch_secret|txn_/);
    expect(calls.every((c) => c.headers.authorization === `Bearer ${KEY}`)).toBe(true);
    expect(calls.some((c) => c.url.searchParams.get("starting_after") === "txn_2")).toBe(true);
  });

  it("refuses a secret key before it is sent anywhere, and any key the app did not ask for", async () => {
    const { app } = await makeApp("personal", { aggregates: INCOME, sources: ["stripe"] });
    const lt = await link(app, ["aggregate"], { aggregates: ["revenue"] });
    serve(() => undefined);
    expect(await code(addSource(lt.link_token, { kind: "stripe_key", key: "sk_live_" + "b".repeat(24) }, DEVICE))).toBe("stripe_key_too_broad");
    expect(calls).toHaveLength(0);
    const plain = await makeApp("personal", { aggregates: INCOME });
    const other = await link(plain.app, ["aggregate"], { aggregates: ["revenue"] });
    expect(await code(addSource(other.link_token, { kind: "stripe_key", key: KEY }, DEVICE))).toBe("unknown_source");
    expect(calls).toHaveLength(0);
  });

  it("gives no answer at all for an account too busy to read in full", async () => {
    const { app } = await makeApp("personal", { aggregates: INCOME, sources: ["stripe"] });
    const lt = await link(app, ["aggregate"], { aggregates: ["revenue"] });
    let n = 0;
    serve((c) => (c.url.searchParams.get("limit") === "1" ? reply({ data: [], has_more: false }) : reply({ data: [tx(`txn_${++n}`, 100, "charge", 1)], has_more: true })));
    await addSource(lt.link_token, { kind: "stripe_key", key: KEY }, DEVICE);
    const { grant_id } = await approve(lt.link_token, { days: 30 }, DEVICE);
    expect(await code(runOperation({ app, grantId: grant_id, operation: "aggregate", input: { aggregate: "revenue" }, channel: "api" }))).toBe("source_unavailable");
  });

  it("reads amounts in the currency's own unit and times in milliseconds", () => {
    expect([major(1099, "eur"), major(1099, "JPY"), major(1099, "kwd"), major(109900, "ugx")]).toEqual([10.99, 1099, 1.099, 1099]);
    expect(stripeTimes({ created: 1_760_000_000, amount: 1_760_000_000, period: { current_period_end: 1_760_000_000 } })).toEqual({ created: 1_760_000_000_000, amount: 1_760_000_000, period: { current_period_end: 1_760_000_000_000 } });
  });
});

describe("Bank account through Enable Banking", () => {
  const BANKS = { aspsps: [{ name: "Mock ASPSP", country: "DE", psu_types: ["personal"], maximum_consent_validity: 15_552_000 }, { name: "Firmenbank", country: "DE", psu_types: ["business"], maximum_consent_validity: 7_776_000 }] };
  const t = (amount: string, dir: "CRDT" | "DBIT", status: string, ago: number, who: string) => ({ transaction_amount: { currency: "EUR", amount }, credit_debit_indicator: dir, status, booking_date: day(ago), creditor: { name: who }, debtor: { name: who }, remittance_information: ["Ref 4711", "Thanks"] });
  const bank = (extra?: (c: Call) => Response | undefined) => (c: Call) => {
    if (c.url.hostname !== "api.enablebanking.com") return undefined;
    const special = extra?.(c);
    if (special) return special;
    if (c.url.pathname === "/aspsps") return reply(BANKS);
    if (c.url.pathname === "/auth") return reply({ url: "https://auth.enablebanking.com/ais/start?sessionid=s1", authorization_id: "a1", psu_id_hash: "h" });
    if (c.url.pathname === "/sessions") return reply({ session_id: "sess-1", accounts: [{ uid: "07cc67f4-45d6-494b-adac-09b5cbc7e2b5", account_id: { iban: "DE00123" }, name: "Jane Doe" }, { name: "closed account" }], aspsp: { name: "Mock ASPSP", country: "DE" }, access: { valid_until: "2027-01-01T00:00:00Z" } });
    if (c.url.pathname.endsWith("/transactions")) {
      const key = c.url.searchParams.get("continuation_key");
      if (!key) return reply({ transactions: [t("82.40", "DBIT", "BOOK", 3, "REWE Markt Berlin"), t("2850.00", "CRDT", "BOOK", 4, "Acme GmbH"), t("999.00", "DBIT", "PDNG", 1, "REWE")], continuation_key: "k1" });
      if (key === "k1") return reply({ transactions: [], continuation_key: "k2" });
      return reply({ transactions: [t("1117.60", "DBIT", "BOOK", 40, "Lidl sagt Danke")], continuation_key: null });
    }
    return undefined;
  };
  async function connected(extra?: (c: Call) => Response | undefined) {
    const { app } = await makeApp("personal", { aggregates: GROCERIES });
    const lt = await link(app, ["aggregate"], { aggregates: ["food"] });
    serve(bank(extra));
    const url = await startLive("bank", lt.link_token, new URLSearchParams({ country: "DE", bank: "Mock ASPSP" }));
    const sent = JSON.parse(calls.find((c) => c.url.pathname === "/auth")!.body);
    await finishLive("bank", new URLSearchParams({ code: "c0de", state: sent.state }), DEVICE);
    return { app, lt, url, sent };
  }

  it("signs every call as the application, for ten minutes", () => {
    const [head, claims, sig] = bankJwt().split(".");
    expect(createVerify("RSA-SHA256").update(`${head}.${claims}`).verify(publicKey, Buffer.from(sig, "base64url"))).toBe(true);
    expect(JSON.parse(Buffer.from(head, "base64url").toString())).toEqual({ typ: "JWT", alg: "RS256", kid: "eb-app" });
    const c = JSON.parse(Buffer.from(claims, "base64url").toString());
    expect([c.iss, c.aud, c.exp - c.iat]).toEqual(["enablebanking.com", "api.enablebanking.com", 600]);
  });

  it("sends the person to their bank and keeps only a session", async () => {
    const { lt, url, sent } = await connected();
    expect(url).toBe("https://auth.enablebanking.com/ais/start?sessionid=s1");
    expect(sent).toMatchObject({ aspsp: { name: "Mock ASPSP", country: "DE" }, psu_type: "personal", redirect_url: "http://localhost:3210/api/oauth/bank/callback" });
    expect(Date.parse(sent.access.valid_until) - Date.now()).toBeLessThanOrEqual(90 * DAY);
    expect(url + JSON.stringify(sent)).not.toContain(lt.link_token);
    const [con] = await readConnections(ownerOfSubject(lt.subject_id), "transactions_");
    expect([con.kind, con.label, con.meta.device]).toEqual(["transactions_bank", "Bank account (Mock ASPSP)", DEVICE]);
    expect(JSON.parse(con.secret)).toEqual({ session: "sess-1", accounts: ["07cc67f4-45d6-494b-adac-09b5cbc7e2b5"], bank: "Mock ASPSP" });
  });

  it("answers a spending range from booked rows only, without merchant names", async () => {
    const { app, lt } = await connected();
    const { grant_id } = await approve(lt.link_token, { days: 30 }, DEVICE);
    const out = await runOperation({ app, grantId: grant_id, operation: "aggregate", input: { aggregate: "food" }, channel: "api" });
    // 82.40 + 1,117.60 = 1,200 in three months, 400 a month. The pending 999 is not counted.
    expect(out.result).toEqual({ bucket: 2, from: 300, to: 600 });
    expect(JSON.stringify(out)).not.toMatch(/REWE|Lidl|Acme|4711/i);
    expect(calls.filter((c) => c.url.pathname.endsWith("/transactions")).map((c) => c.url.searchParams.get("continuation_key"))).toEqual([null, "k1", "k2"]);
  });

  it("only offers banks from the list, and only to private persons", async () => {
    const { app } = await makeApp("personal", { aggregates: GROCERIES });
    const lt = await link(app, ["aggregate"], { aggregates: ["food"] });
    serve(bank());
    for (const name of ["Firmenbank", "Bank of Nowhere"]) expect(await code(startLive("bank", lt.link_token, new URLSearchParams({ country: "DE", bank: name })))).toBe("unknown_bank");
    expect(await code(startLive("bank", lt.link_token, new URLSearchParams({ country: "XX", bank: "Mock ASPSP" })))).toBe("unknown_country");
    expect(calls.some((c) => c.url.pathname === "/auth")).toBe(false);
  });

  it("asks the person to connect again when the bank ended the session", async () => {
    const { app, lt } = await connected((c) => (c.url.pathname.endsWith("/transactions") ? reply({ message: "Session is expired", code: 401, error: "EXPIRED_SESSION" }, 401) : undefined));
    const { grant_id } = await approve(lt.link_token, { days: 30 }, DEVICE);
    const err = await runOperation({ app, grantId: grant_id, operation: "aggregate", input: { aggregate: "food" }, channel: "api" }).catch((e) => e);
    expect([err.code, err.message]).toEqual(["source_unavailable", "Access to the bank account has ended. Connect it again."]);
  });

  it("takes a returning sign-in once, from the same browser, at the provider it started with", async () => {
    const { app } = await makeApp("personal", { aggregates: GROCERIES });
    const lt = await link(app, ["aggregate"], { aggregates: ["food"] });
    serve(bank());
    const begin = async () => { await startLive("bank", lt.link_token, new URLSearchParams({ country: "DE", bank: "Mock ASPSP" })); return JSON.parse(calls.filter((c) => c.url.pathname === "/auth").pop()!.body).state as string; };
    const back = (state: string) => new URLSearchParams({ code: "c0de", state });
    expect(await code(finishLive("microsoft", back(await begin()), DEVICE))).toBe("invalid_state");
    expect(await code(finishLive("bank", back(await begin()), null))).toBe("invalid_state");
    const state = await begin();
    expect(await finishLive("bank", back(state), DEVICE)).toBe(`http://localhost:3210/connect/${lt.link_token}`);
    expect(await code(finishLive("bank", back(state), DEVICE))).toBe("invalid_state");
    // Coming back without a code (the person cancelled) connects nothing.
    expect(await finishLive("bank", new URLSearchParams({ error: "access_denied", state: await begin() }), DEVICE)).toMatch(/\?notice=cancelled$/);
    expect(await readConnections(ownerOfSubject(lt.subject_id), "transactions_")).toHaveLength(1);
  });
});

describe("Outlook calendar", () => {
  const ev = (start: string, end: string, showAs = "busy", more: object = {}) => ({ subject: "Therapy", start: { dateTime: start, timeZone: "UTC" }, end: { dateTime: end, timeZone: "UTC" }, showAs, isCancelled: false, ...more });
  const graph = (pages: Record<string, unknown>) => (c: Call) => {
    if (c.url.hostname === "login.microsoftonline.com") {
      const f = new URLSearchParams(c.body);
      return reply(f.get("grant_type") === "authorization_code" ? { refresh_token: "refresh-1" } : { access_token: "access", refresh_token: `${f.get("refresh_token")}+` });
    }
    if (c.url.hostname === "graph.microsoft.com") return reply(pages[c.url.searchParams.get("$skip") ?? "0"]);
    return undefined;
  };
  async function connected(pages: Record<string, unknown>) {
    const { app } = await makeApp("personal");
    const lt = await link(app, ["find_slots"]);
    serve(graph(pages));
    const url = await startLive("microsoft", lt.link_token, new URLSearchParams());
    await finishLive("microsoft", new URLSearchParams({ code: "c0de", state: stateOf(url) }), DEVICE);
    return { lt, url };
  }
  const FROM = Date.parse("2026-11-16T00:00:00Z"), TO = Date.parse("2026-11-23T00:00:00Z");

  it("asks for the narrowest calendar permission and reads only times", async () => {
    const { lt, url } = await connected({
      "0": { value: [ev("2026-11-17T09:00:00.0000000", "2026-11-17T10:00:00.0000000"), ev("2026-11-17T12:00:00.0000000", "2026-11-17T13:00:00.0000000", "free")], "@odata.nextLink": "https://graph.microsoft.com/v1.0/me/calendarView?$skip=1" },
      "1": { value: [ev("2026-11-17T09:30:00.0000000", "2026-11-17T11:00:00.0000000", "tentative"), ev("2026-11-18T09:00:00.0000000", "2026-11-18T10:00:00.0000000", "busy", { isCancelled: true })] },
    });
    expect(new URL(url).searchParams.get("scope")).toBe("offline_access Calendars.ReadBasic");
    expect(url).not.toMatch(/ms-secret/);
    const { busy } = await busyFor(lt.subject_id, FROM, TO, "Europe/Berlin", DEVICE);
    expect(busy).toEqual([[Date.parse("2026-11-17T09:00:00Z"), Date.parse("2026-11-17T11:00:00Z")]]);
    const asked = calls.find((c) => c.url.hostname === "graph.microsoft.com")!;
    expect(asked.url.searchParams.get("$select")).toBe("start,end,showAs,isCancelled");
    // Microsoft renews the token on each use; the next read uses the renewed one.
    await busyFor(lt.subject_id, FROM, TO, "Europe/Berlin", DEVICE);
    expect(calls.filter((c) => c.url.hostname === "login.microsoftonline.com").map((c) => new URLSearchParams(c.body).get("refresh_token")).slice(-2)).toEqual(["refresh-1", "refresh-1+"]);
  });

  it("does not follow a next page to another host, and does not guess a time zone", async () => {
    const a = await connected({ "0": { value: [], "@odata.nextLink": "https://graph.evil-site.com/v1.0/me/calendarView?$skip=1" } });
    expect(await code(busyFor(a.lt.subject_id, FROM, TO, "Europe/Berlin", DEVICE))).toBe("source_unavailable");
    expect(calls.some((c) => c.url.hostname === "graph.evil-site.com")).toBe(false);
    await fresh();
    const b = await connected({ "0": { value: [{ ...ev("2026-11-17T09:00:00.0000000", "2026-11-17T10:00:00.0000000"), start: { dateTime: "2026-11-17T09:00:00.0000000", timeZone: "Pacific Standard Time" } }] } });
    expect(await code(busyFor(b.lt.subject_id, FROM, TO, "Europe/Berlin", DEVICE))).toBe("source_unavailable");
  });
});

describe("GitHub work summary", () => {
  const viewer = {
    login: "jane-doe", createdAt: "2019-03-01T00:00:00Z",
    repositories: { totalCount: 3, nodes: [
      { name: "secret-startup", isPrivate: true, pushedAt: new Date(Date.now() - 10 * DAY).toISOString(), languages: { edges: [{ size: 6000, node: { name: "TypeScript" } }, { size: 1000, node: { name: "CSS" } }] } },
      { name: "dotfiles", isPrivate: false, pushedAt: "2021-01-01T00:00:00Z", languages: { edges: [{ size: 3000, node: { name: "Python" } }, { size: 10, node: { name: "<script>alert(1)</script>" } }] } },
      null,
    ] },
    contributionsCollection: { totalCommitContributions: 900, totalPullRequestContributions: 120, totalPullRequestReviewContributions: 60, totalIssueContributions: 20, restrictedContributionsCount: 700, contributionCalendar: { totalContributions: 1100 } },
  };
  const github = (graphql: () => Response) => (c: Call) => {
    if (c.url.hostname === "github.com" && c.url.pathname === "/login/oauth/access_token") return reply({ access_token: "gho_token", scope: "read:user", token_type: "bearer" });
    if (c.url.hostname === "api.github.com" && c.url.pathname === "/graphql") return graphql();
    if (c.url.hostname === "api.github.com" && c.method === "DELETE") return new Response(null, { status: 204 });
    return undefined;
  };

  it("keeps counts, drops names, and gives the access back", async () => {
    const { app } = await makeApp("personal", { profiles: { dev: { title: "Your work", attributes: [{ key: "level", label: "Experience", options: [{ id: "junior", label: "Under 2 years" }, { id: "senior", label: "5 years or more" }] }] } }, sources: ["github"] });
    const lt = await link(app, ["profile"], { profiles: ["dev"] });
    serve(github(() => reply({ data: { viewer } })));
    const url = await startLive("github", lt.link_token, new URLSearchParams());
    expect([new URL(url).searchParams.get("scope"), new URL(url).searchParams.get("client_id")]).toEqual(["read:user", "gh-client"]);
    await finishLive("github", new URLSearchParams({ code: "c0de", state: stateOf(url) }), DEVICE);
    const [con] = await readConnections(ownerOfSubject(lt.subject_id), "documents_");
    expect([con.kind, con.meta.access_returned]).toEqual(["documents_github", true]);
    expect(con.secret).toContain("Main languages by amount of code: TypeScript 60%, Python 30%, CSS 10%.");
    expect(con.secret).toContain("Contributions in the last 12 months: 1100 (commits 900, pull requests 120, reviews 60, issues 20).");
    expect(con.secret).toMatch(/Repositories worked on in the last 12 months: 1\./);
    expect(con.secret).not.toMatch(/gho_token|secret-startup|dotfiles|jane-doe|script/);
    const revoke = calls.find((c) => c.method === "DELETE")!;
    expect(revoke.url.pathname).toBe("/applications/gh-client/grant");
    expect(revoke.headers.authorization).toBe(`Basic ${Buffer.from("gh-client:gh-secret").toString("base64")}`);
    expect(JSON.parse(revoke.body)).toEqual({ access_token: "gho_token" });
  });

  it("is offered only by apps that ask for it, and gives the access back even when reading fails", async () => {
    const plain = await makeApp("personal", { profiles: { dev: { title: "Your work", attributes: [{ key: "level", label: "Experience", options: [{ id: "junior", label: "Under 2 years" }, { id: "senior", label: "5 years or more" }] }] } } });
    const no = await link(plain.app, ["profile"], { profiles: ["dev"] });
    serve(github(() => reply({ message: "Bad credentials" }, 401)));
    expect(await code(startLive("github", no.link_token, new URLSearchParams()))).toBe("unknown_source");
    const { app } = await makeApp("personal", { profiles: plain.app.config.profiles, sources: ["github"] });
    const lt = await link(app, ["profile"], { profiles: ["dev"] });
    const url = await startLive("github", lt.link_token, new URLSearchParams());
    expect(await code(finishLive("github", new URLSearchParams({ code: "c0de", state: stateOf(url) }), DEVICE))).toBe("source_unavailable");
    expect(calls.filter((c) => c.method === "DELETE")).toHaveLength(1);
    expect(await readConnections(ownerOfSubject(lt.subject_id), "documents_")).toHaveLength(0);
  });

  it("writes a summary from an empty account without inventing anything", () => {
    expect(githubSummary({}, Date.parse("2026-11-11T00:00:00Z"))).toBe("GitHub work summary (read once from GitHub on 2026-11-11)\n- Own repositories Relay was allowed to see: 0.\n- Repositories worked on in the last 12 months: 0.\n- Contributions in the last 12 months: 0 (commits 0, pull requests 0, reviews 0, issues 0).");
  });
});

describe("Company connectors", () => {
  const RK = "rk_live_" + "c".repeat(24);
  async function company(secret: unknown, check: Record<string, unknown>) {
    const { app } = await makeApp("company");
    const con = await addConnection(ownerOfApp(app.id), "company_x", "Connector", JSON.stringify(validateCompanySecret(secret)));
    const config = validateConfig({ checks: { ask: { title: "Ask", connector: con.id, ...check } } });
    const { setConfig } = await import("@/lib/apps");
    app.config = await setConfig(app.id, config);
    const grant = await createPolicyGrant(app, { label: "agent", operations: ["check"], checks: ["ask"], days: 30 });
    const ask = (params: Record<string, string>) => runOperation({ app, grantId: grant.id, operation: "check", input: { check: "ask", params }, channel: "mcp" });
    return { app, ask };
  }
  const REFUND = { path: "/charges/{charge_id}", params: { charge_id: { pattern: "ch_[A-Za-z0-9]{4,40}" } }, conditions: [{ field: "paid", op: "is_true", fail: "not_paid" }, { field: "refunded", op: "is_false", fail: "already_refunded" }, { field: "created", op: "within_days", value: 30, fail: "too_old" }] };

  it("Stripe: answers yes or no about one charge", async () => {
    const { ask } = await company({ type: "stripe", key: RK }, REFUND);
    const charge = (ago: number) => ({ id: "ch_1", object: "charge", paid: true, refunded: false, created: Math.floor((Date.now() - ago * DAY) / 1000), billing_details: { email: "jane@example.com", name: "Jane Doe" } });
    serve((c) => (c.url.href === "https://api.stripe.com/v1/charges/ch_new1" ? reply(charge(10)) : c.url.href === "https://api.stripe.com/v1/charges/ch_old1" ? reply(charge(45)) : c.url.hostname === "api.stripe.com" ? reply({ error: { type: "invalid_request_error" } }, 404) : undefined));
    const yes = await ask({ charge_id: "ch_new1" });
    expect(yes.result).toEqual({ answer: true, reason: "ok" });
    expect((await ask({ charge_id: "ch_old1" })).result).toEqual({ answer: false, reason: "too_old" });
    expect((await ask({ charge_id: "ch_none" })).result).toEqual({ answer: false, reason: "not_found" });
    expect(JSON.stringify(yes)).not.toMatch(/jane|Jane/);
    expect(calls[0].headers.authorization).toBe(`Bearer ${RK}`);
  });

  it("Stripe: reads single objects only, and never takes a secret key", async () => {
    expect(() => validateCompanySecret({ type: "stripe", key: "sk_live_" + "d".repeat(24) })).toThrow(/secret key/);
    const { ask } = await company({ type: "stripe", key: RK }, { ...REFUND, path: "/payouts/{charge_id}" });
    serve(() => undefined);
    expect(await code(ask({ charge_id: "ch_new1" }))).toBe("connector_mismatch");
    expect(calls).toHaveLength(0);
  });

  it("HubSpot: asks only for the fields the check names", async () => {
    const { ask } = await company({ type: "hubspot", token: "service-key-" + "e".repeat(20) }, { path: "/deals/{deal_id}", params: { deal_id: { pattern: "[0-9]{1,15}" } }, conditions: [{ field: "dealstage", op: "eq", value: "closedwon", fail: "not_won" }, { field: "amount", op: "gte", value: 1000, fail: "too_small" }] });
    serve((c) => (c.url.hostname !== "api.hubapi.com" ? undefined : c.url.pathname.endsWith("/42") ? reply({ id: "42", properties: { dealstage: "closedwon", amount: "1500.00", hs_object_id: "42" }, createdAt: "2026-01-01T00:00:00Z", archived: false }) : reply({ status: "error", category: "OBJECT_NOT_FOUND" }, 404)));
    expect((await ask({ deal_id: "42" })).result).toEqual({ answer: true, reason: "ok" });
    expect((await ask({ deal_id: "43" })).result).toEqual({ answer: false, reason: "not_found" });
    expect(calls[0].url.pathname).toBe("/crm/v3/objects/0-3/42");
    expect(calls[0].url.searchParams.get("properties")).toBe("dealstage,amount");
  });

  it("HubSpot: can look a contact up by email", async () => {
    const { ask } = await company({ type: "hubspot", token: "service-key-" + "e".repeat(20) }, { path: "/contacts/email/{email}", params: { email: { pattern: "[a-z0-9.]{1,30}@[a-z0-9.]{1,30}" } }, conditions: [{ field: "lifecyclestage", op: "eq", value: "customer", fail: "not_a_customer" }] });
    serve((c) => (c.url.hostname === "api.hubapi.com" ? reply({ id: "7", properties: { lifecyclestage: "lead" } }) : undefined));
    expect((await ask({ email: "jane@example.com" })).result).toEqual({ answer: false, reason: "not_a_customer" });
    expect(calls[0].url.pathname).toBe("/crm/v3/objects/0-1/jane%40example.com");
    expect(calls[0].url.searchParams.get("idProperty")).toBe("email");
  });

  const ORDER = { tool: "get_order", params: { order_id: { pattern: "NW-[0-9]{4}" } }, conditions: [{ field: "status", op: "eq", value: "delivered", fail: "not_delivered_yet" }] };
  const MCP = { type: "mcp", url: "https://mcp.shop-tools.com/mcp", header_name: "Authorization", header_value: "Bearer shop-token" };

  it("MCP server, current protocol: one self-describing call", async () => {
    const { ask } = await company(MCP, ORDER);
    serve((c) => reply({ jsonrpc: "2.0", id: JSON.parse(c.body).id, result: { resultType: "complete", content: [{ type: "text", text: "Order for Jane Doe" }], structuredContent: { status: "delivered", customer: "Jane Doe" } } }));
    const out = await ask({ order_id: "NW-1001" });
    expect(out.result).toEqual({ answer: true, reason: "ok" });
    expect(JSON.stringify(out)).not.toContain("Jane");
    expect(calls).toHaveLength(1);
    expect(calls[0].headers).toMatchObject({ authorization: "Bearer shop-token", "mcp-method": "tools/call", "mcp-name": "get_order", "mcp-protocol-version": "2026-07-28" });
    expect(JSON.parse(calls[0].body).params).toMatchObject({ name: "get_order", arguments: { order_id: "NW-1001" } });
  });

  it("MCP server, older protocol: falls back to the handshake and keeps the session", async () => {
    const { ask } = await company(MCP, ORDER);
    serve((c) => {
      const m = JSON.parse(c.body);
      if (c.headers["mcp-protocol-version"] === "2026-07-28") return reply({ jsonrpc: "2.0", id: m.id, error: { code: -32600, message: "Bad Request: Server not initialized" } }, 400);
      if (m.method === "initialize") return reply({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "shop" } } }, 200, { "mcp-session-id": "sess-42" });
      if (m.method === "notifications/initialized") return new Response(null, { status: 202 });
      return new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify({ status: "shipped" }) }] } })}\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
    });
    expect((await ask({ order_id: "NW-1001" })).result).toEqual({ answer: false, reason: "not_delivered_yet" });
    expect(calls.map((c) => JSON.parse(c.body).method)).toEqual(["tools/call", "initialize", "notifications/initialized", "tools/call"]);
    expect(calls[3].headers).toMatchObject({ "mcp-session-id": "sess-42", "mcp-protocol-version": "2025-06-18" });
  });

  it("MCP server: an error from the tool means no record, prose is never guessed at, private hosts are refused", async () => {
    const { ask } = await company(MCP, ORDER);
    const say = (result: unknown) => serve((c) => reply({ jsonrpc: "2.0", id: JSON.parse(c.body).id, result }));
    say({ isError: true, content: [{ type: "text", text: "No such order" }] });
    expect((await ask({ order_id: "NW-1001" })).result).toEqual({ answer: false, reason: "not_found" });
    say({ content: [{ type: "text", text: "The order was delivered to Jane Doe." }] });
    expect(await code(ask({ order_id: "NW-1002" }))).toBe("source_unavailable");
    say({ tools: [] });
    expect(await code(testCompanySecret(validateCompanySecret(MCP)))).toBe("invalid_connector");
    for (const url of ["http://mcp.shop-tools.com/mcp", "https://localhost/mcp", "https://10.0.0.5/mcp", "https://169.254.169.254/mcp"]) expect(() => validateCompanySecret({ type: "mcp", url })).toThrow();
  });

  it("refuses a parameter that would climb out of the registered path", async () => {
    const { app } = await makeApp("company");
    const con = await addConnection(ownerOfApp(app.id), "company_rest", "API", JSON.stringify(validateCompanySecret({ type: "rest", base_url: "https://api.shop-tools.com/v1/orders" })));
    serve(() => reply({ status: "delivered" }));
    expect(await code(lookupRecord(app, { connector: con.id, path: "/{id}" }, [".."], { id: ".." }))).toBe("invalid_params");
    expect(calls).toHaveLength(0);
  });
});
