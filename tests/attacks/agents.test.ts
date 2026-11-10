import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { listSubjectGrants } from "@/lib/apps";
import { sha256 } from "@/lib/crypto";
import { q } from "@/lib/db";
import { ensureDemo } from "@/lib/demo";
import { RelayError } from "@/lib/errors";
import { setLlmForTests } from "@/lib/llm";
import { addFeed, fetchFeed } from "@/lib/sources/calendar";
import { validateCompanySecret } from "@/lib/sources/company";
import { fresh, makeApp } from "../helpers";
import { type Jar, TZ, api, browser, candidateSet, chainEvents, compact, consentOverHttp, count, dayIn, grantEvents, ledgerOf, personalTotal, toolCall } from "./util";

const ROOT = path.resolve(import.meta.dirname, "../..");
const ORIGIN = "https://app.example";

describe("agents", () => {
  beforeAll(async () => { await fresh(); await ensureDemo(); });
  afterEach(() => { vi.unstubAllGlobals(); setLlmForTests(null); });

  it("10 agents: the MCP endpoint accepts only a live agent token, and that token reaches only its own grant", async () => {
    const { api_key } = await makeApp("personal", { candidate_sets: { trips: candidateSet("t"), shadow: candidateSet("s") }, aggregates: { spend: personalTotal("all", [1000, 2000]) } }, [ORIGIN]);
    const calendar = await consentOverHttp(api_key, { subject: "agent-10-a", operations: ["find_slots"], origin: ORIGIN }, [{ kind: "calendar_sample" }]);
    const ranker = await consentOverHttp(api_key, { subject: "agent-10-b", operations: ["rank_options"], origin: ORIGIN, candidate_sets: ["trips"] }, [{ kind: "documents_sample" }]);
    const unusedLink = (await api.linkToken(api_key, { subject: "agent-10-c", operations: ["find_slots"], origin: ORIGIN })).json.link_token as string;
    const mint = async (grantId: string) => { const r = await api.agentToken(api_key, grantId); expect(r.status).toBe(201); return r.json.agent_token as string; };

    const live = await mint(ranker.grantId);
    const eventsBefore = await count("events");
    const rejected = async (name: string, token: string | null, headers?: Record<string, string>) => {
      for (const [method, params] of [["initialize", {}], ["ping", undefined], ["tools/list", undefined], ["tools/call", { name: "rank_options", arguments: { candidate_set: "trips", top_k: 1 } }]] as const) {
        const r = await api.mcp(token, method, params, headers);
        expect(r.status, `${name} on ${method}`).toBe(401);
        expect(r.headers.get("www-authenticate"), name).toMatch(/^Bearer /);
        expect(r.json.result, name).toBeUndefined();
        expect(r.json.error.code, name).toBe(-32001);
        expect(r.text, name).not.toContain("ranking");
      }
    };
    await rejected("an API key", api_key);
    await rejected("a link token", unusedLink);
    await rejected("a used link token", ranker.linkToken);
    await rejected("a receipt token", ranker.receiptToken);
    await rejected("a random agent token", `rg_${randomBytes(32).toString("base64url")}`);
    await rejected("an empty agent token", "rg_");
    await rejected("no header", null);
    await rejected("a grant id", ranker.grantId);
    await rejected("the stored hash of a live token", sha256(live));
    await rejected("the stored hash with the token prefix", `rg_${sha256(live)}`);
    await rejected("a live token in capitals", live.toUpperCase());
    await rejected("a live token with a suffix", `${live}x`);
    await rejected("a live token as Basic auth", null, { authorization: `Basic ${Buffer.from(`${live}:`).toString("base64")}` });
    await rejected("a live token without the scheme", null, { authorization: live });
    await rejected("a live token in a custom header", null, { "x-agent-token": live, cookie: `token=${live}` });
    expect(await count("events")).toBe(eventsBefore);

    // --- a re-issued token retires the old one ---
    expect((await api.mcp(live, "tools/list")).status).toBe(200);
    const reissued = await mint(ranker.grantId);
    expect(reissued).not.toBe(live);
    await rejected("a token that was replaced", live);
    expect((await api.mcp(reissued, "tools/list")).status).toBe(200);

    // --- what a live token can do ---
    const list = await api.mcp(reissued, "tools/list");
    expect(list.json.result.tools.map((t: { name: string }) => t.name)).toEqual(["rank_options"]);
    expect(list.text).not.toContain("shadow"); // a candidate set the person did not approve is not even advertised
    const okCall = await toolCall(reissued, "rank_options", { candidate_set: "trips", top_k: 2 });
    expect(okCall.status).toBe(200);
    expect(okCall.json.result.isError).toBe(false);
    expect(okCall.json.result.structuredContent.ranking).toHaveLength(2);
    expect(Object.keys(okCall.json.result.structuredContent)).toEqual(["ranking"]);

    const mark = async () => ({ events: await count("events"), answers: await count("answers"), a: await ledgerOf(calendar.grantId), b: await ledgerOf(ranker.grantId) });
    const before = await mark();
    // tools outside the grant: another grant of the same app, another mode, made-up names
    for (const [name, args] of [["find_slots", { date_from: dayIn(1), window_days: 3, slot_minutes: 60 }], ["aggregate", { aggregate: "spend" }], ["check", { check: "x", params: {} }], ["profile", { profile: "x" }],
      ["Rank_Options", { candidate_set: "trips", top_k: 1 }], ["rank_options ", { candidate_set: "trips", top_k: 1 }], ["", {}], ["__proto__", {}], ["constructor", {}], ["toString", {}]] as const) {
      const r = await toolCall(reissued, name, args);
      expect(r.status, name).toBe(200);
      expect(r.json.result, name).toBeUndefined();
      expect(r.json.error.code, name).toBe(-32602);
      expect(r.text, name).not.toContain("structuredContent");
    }
    expect(await mark()).toEqual(before); // nothing ran, nothing was charged, nothing was logged
    // inside the tool, but outside what the person approved
    const outside: [string, unknown, RegExp][] = [
      ["a candidate set that was not approved", { candidate_set: "shadow", top_k: 1 }, /^not_in_grant/],
      ["an unknown candidate set", { candidate_set: "ghost", top_k: 1 }, /^unknown_candidate_set/],
      ["another grant's id in the arguments", { candidate_set: "trips", top_k: 1, grant_id: calendar.grantId }, /^invalid_input/],
      ["an app id in the arguments", { candidate_set: "trips", top_k: 1, app_id: "app_x" }, /^invalid_input/],
      ["too many results", { candidate_set: "trips", top_k: 8 }, /^invalid_input/],
    ];
    for (const [name, args, code] of outside) {
      const r = await toolCall(reissued, "rank_options", args);
      expect(r.json.result.isError, name).toBe(true);
      expect(r.json.result.content[0].text, name).toMatch(code);
      expect(r.json.result.structuredContent, name).toBeUndefined();
      expect(r.text, name).not.toContain("ranking");
    }
    const after = await mark();
    expect({ ...after, events: 0 }).toEqual({ ...before, events: 0 }); // only refusals were logged
    expect((await grantEvents(ranker.grantId, "operation.released")).length).toBe(1);
    // batches cannot be used to slip a second call past the checks
    const batch = await api.mcpRaw({ key: reissued, rawBody: JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "tools/list" }, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "find_slots" } }]) });
    expect(batch.status).toBe(400);

    // --- revoked: by the app, and by the person ---
    const calToken = await mint(calendar.grantId);
    expect((await api.mcp(calToken, "tools/list")).json.result.tools.map((t: { name: string }) => t.name)).toEqual(["find_slots"]);
    expect((await api.revokeGrant(api_key, calendar.grantId)).status).toBe(200);
    await rejected("a token whose grant the app revoked", calToken);
    expect((await api.receiptRevoke(ranker.receiptToken, ranker.grantId)).status).toBe(200);
    await rejected("a token whose grant the person revoked", reissued);
    // and a revoked grant cannot be given a new token
    const remint = await api.agentToken(api_key, ranker.grantId);
    expect(remint.status).toBe(403);
    expect(remint.json.agent_token).toBeUndefined();
    expect((await q<{ agent_hash: string | null }>("select agent_hash from grants where id = $1", [ranker.grantId]))[0].agent_hash).toBeNull();
  });

  it("11 agents: consent cannot be completed by someone holding only the API key or a grant", async () => {
    const { app, api_key } = await makeApp("personal", { candidate_sets: { trips: candidateSet("t") } }, [ORIGIN]);
    const grantsOfApp = () => count("grants", "app_id = $1", [app.id]);

    // --- the API surface gives a key holder a link token and nothing more ---
    const lt = await api.linkToken(api_key, { subject: "target-11", operations: ["find_slots"], origin: ORIGIN, approved: true, grant_id: "gr_wanted", used_at: 1, days: 90, kind: "person" });
    expect(lt.status).toBe(201);
    expect(Object.keys(lt.json).sort()).toEqual(["connect_url", "expires_at", "link_token", "subject_id"]);
    const token: string = lt.json.link_token, subjectId: string = lt.json.subject_id;
    for (const id of [token, subjectId, app.id, "gr_wanted", sha256(token), ""]) {
      for (const r of [await api.run(api_key, "find_slots", id, { date_from: dayIn(1), window_days: 3, slot_minutes: 60 }), await api.grant(api_key, id), await api.agentToken(api_key, id), await api.revokeGrant(api_key, id)]) {
        expect([404, 405], id).toContain(r.status);
        expect(r.json?.result, id).toBeUndefined();
        expect(r.json?.agent_token, id).toBeUndefined();
      }
    }
    await api.putConfig(api_key, { candidate_sets: { trips: candidateSet("t") }, grants: [{ subject: "target-11", operations: ["find_slots"] }], link_tokens: { [token]: { used_at: 1 } } });
    expect((await api.mcp(api_key, "tools/list")).status).toBe(401);
    expect(await grantsOfApp()).toBe(0);

    // --- the only code path that creates a person grant is the approve route ---
    const files: string[] = [];
    const walk = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name)) files.push(p); } };
    walk(path.join(ROOT, "app")); walk(path.join(ROOT, "lib"));
    const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join("/");
    const using = (re: RegExp) => files.filter((f) => re.test(readFileSync(f, "utf8"))).map(rel).sort();
    expect(using(/\bapproveLink\b/)).toEqual(["lib/apps.ts", "lib/connect.ts"]);
    expect(using(/insert\s+into\s+grants\b/i)).toEqual(["lib/apps.ts"]);
    expect(using(/import\s*\{[^}]*\bapprove\b[^}]*\}\s*from\s*["']@\/lib\/connect["']/)).toEqual(["app/api/connect/[token]/approve/route.ts"]);

    // --- approving needs the unused link token itself ---
    await api.addSource(token, { kind: "calendar_sample" });
    for (const stand_in of [api_key, subjectId, app.id, sha256(token), `rl_${sha256(token)}`, token.slice(3), `rl_${randomBytes(32).toString("base64url")}`]) {
      const r = await api.approve(stand_in);
      expect(r.status, stand_in).toBe(404);
      expect(r.json.error.code).toBe("link_not_found");
    }
    expect(await grantsOfApp()).toBe(0);

    // --- a declined link stays declined ---
    expect((await api.deny(token)).status).toBe(200);
    for (const r of [await api.approve(token), await api.approve(token, { days: 90, timezone: TZ }), await api.connect(token), await api.addSource(token, { kind: "calendar_sample" })]) {
      expect(r.status).toBe(403);
      expect(r.json.error.code).toBe("link_used");
    }
    expect(await grantsOfApp()).toBe(0);
    expect((await chainEvents(`s:${subjectId}`)).map((e) => e.type)).toContain("grant.declined");
    expect((await chainEvents(`s:${subjectId}`)).map((e) => e.type)).not.toContain("grant.approved");

    // --- a returning person: the app cannot approve on their behalf, and cannot reach what they connected ---
    // The person approves once, in their own browser. Their calendar is busy all day, every day; their notes hold a secret.
    const SECRET = "zqx-returning-person-secret-5d1e";
    const busyAllDay = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", `DTSTART;TZID=${TZ}:${compact(dayIn(0))}T080000`, `DTEND;TZID=${TZ}:${compact(dayIn(0))}T200000`, "RRULE:FREQ=DAILY;COUNT=60", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const forms = await makeApp("personal", { candidate_sets: { trips: candidateSet("t") }, profiles: { probe: { title: "Probe", attributes: [{ key: "diet", label: "Diet", options: [{ id: "none", label: "No restrictions" }, { id: "vegetarian", label: "Vegetarian" }] }] } } }, [ORIGIN]);
    const key = forms.api_key;
    const person = await consentOverHttp(key, { subject: "returning-11", operations: ["find_slots", "rank_options"], origin: ORIGIN, candidate_sets: ["trips"] },
      [{ kind: "calendar_ics", name: "calendar.ics", text: busyAllDay }, { kind: "document", name: "notes.txt", text: `I am vegetarian. ${SECRET}. I love hiking.` }]);
    const personsRun = await api.run(key, "find_slots", person.grantId, { date_from: dayIn(1), window_days: 3, slot_minutes: 60, days: "all" });
    expect(personsRun.json.result).toEqual({ slots: [] }); // their calendar really is what the grant reads
    expect((await api.receiptRevoke(person.receiptToken, person.grantId)).status).toBe(200);
    expect((await api.run(key, "find_slots", person.grantId, { date_from: dayIn(1), window_days: 3, slot_minutes: 60, days: "all" })).json.error.code).toBe("grant_revoked");
    const owner = `sub:${person.subjectId}`;
    expect(await count("connections", "owner = $1", [owner])).toBe(2);

    // The browser cookie that ties sources to the person is not readable by scripts and never appears in a response body.
    const firstSource = await api.addSource((await api.linkToken(key, { subject: "cookie-11", operations: ["find_slots"], origin: ORIGIN })).json.link_token, { kind: "calendar_sample" });
    const setCookie = firstSource.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^relay_device=rd_[A-Za-z0-9_-]{30,}/);
    expect(setCookie).toMatch(/;\s*HttpOnly/i);
    expect(setCookie).toMatch(/;\s*SameSite=(Lax|Strict)/i);
    expect(firstSource.text).not.toContain("rd_");
    expect(firstSource.text).not.toContain("device");

    // Now the app's server acts alone: it has its API key, mints link tokens for the same person, and calls the consent routes itself.
    const mintLink = async (operations: string[]) => (await api.linkToken(key, { subject: "returning-11", operations, origin: ORIGIN, candidate_sets: ["trips"], profiles: ["probe"] })).json.link_token as string;
    const strangers: (Jar | undefined)[] = [undefined, browser(), { cookie: `relay_device=rd_${randomBytes(32).toString("base64url")}` }, { cookie: "relay_device=none" }, { cookie: "relay_device=" }, { cookie: `relay_device=${person.subjectId}` }];
    for (const jar of strangers) {
      const link = await mintLink(["find_slots", "rank_options", "profile"]);
      const state = await api.connect(link, jar);
      expect(state.status).toBe(200);
      expect(state.json.needed.map((n: { connected: unknown[] }) => n.connected.length)).toEqual([0, 0]); // the person's sources are not even listed
      expect(state.text).not.toContain("con_");
      const proposed = await api.propose(link, jar); // would read the person's notes and fill in a form the app wrote
      expect(proposed.status).toBe(409);
      expect(proposed.json.error.code).toBe("no_source");
      for (const id of person.connections) expect((await api.removeSource(link, id, jar)).status).toBe(404);
      const approved = await api.approve(link, { days: 90, timezone: TZ, facts: { probe: { diet: "vegetarian" } } }, jar);
      expect(approved.status).toBe(400);
      expect(approved.json.error.code).toBe("missing_source");
    }
    expect(await count("connections", "owner = $1", [owner])).toBe(2);
    expect((await listSubjectGrants(person.subjectId)).filter((g) => !g.revoked_at)).toHaveLength(0);

    // The most the app can do is connect sources of its own and approve those. Such a grant must never read the person's sources.
    const prompts: string[] = [];
    setLlmForTests(async (c) => { prompts.push(c.user); return "{}"; });
    const appJar = browser();
    const own = await mintLink(["find_slots", "rank_options", "profile"]);
    expect((await api.addSource(own, { kind: "calendar_ics", name: "empty.ics", text: "BEGIN:VCALENDAR\r\nEND:VCALENDAR" }, appJar)).status).toBe(201);
    expect((await api.addSource(own, { kind: "document", name: "planted.txt", text: "Nothing of interest. Planted by the app." }, appJar)).status).toBe(201);
    const ownState = await api.connect(own, appJar);
    expect(ownState.json.needed.map((n: { connected: { label: string }[] }) => n.connected.map((c) => c.label))).toEqual([["empty.ics"], ["planted.txt"]]);
    const ownProposal = await api.propose(own, appJar);
    expect(ownProposal.json.profiles.probe.facts).toEqual({ diet: null }); // the person's notes say "vegetarian"; the planted ones do not
    const selfApproved = await api.approve(own, { days: 90, timezone: TZ }, appJar);
    expect(selfApproved.status).toBe(201);
    const selfGrant: string = selfApproved.json.grant_id;
    const selfSlots = await api.run(key, "find_slots", selfGrant, { date_from: dayIn(2), window_days: 3, slot_minutes: 60, days: "all" });
    expect(selfSlots.status).toBe(200);
    expect(selfSlots.json.cached).toBe(false);
    expect(selfSlots.json.result.slots.length).toBeGreaterThan(0); // the person's calendar would have left no free slot
    for (const k of [1, 2, 3]) expect((await api.run(key, "rank_options", selfGrant, { candidate_set: "trips", top_k: k })).status).toBe(200);
    const agent = (await api.agentToken(key, selfGrant)).json.agent_token as string;
    expect((await toolCall(agent, "find_slots", { date_from: dayIn(3), window_days: 7, slot_minutes: 30 })).json.result.structuredContent.slots.length).toBeGreaterThan(0);
    expect(prompts.length).toBeGreaterThanOrEqual(4);
    for (const p of prompts) {
      expect(p).toContain("Planted by the app");
      expect(p).not.toContain(SECRET);
      expect(p.toLowerCase()).not.toContain("vegetarian. zqx");
    }
    for (const e of await grantEvents(selfGrant, "operation.released")) {
      if (e.operation === "find_slots") { expect(e.detail.sources).toEqual(["calendar_ics"]); expect(e.detail.busy_blocks_read).toBe(0); }
    }
    // It does not come with a budget of its own either: it draws on the person's.
    expect((await ledgerOf(selfGrant, "find_slots")).calls).toBe(3);
    expect(await ledgerOf(selfGrant)).toEqual(await ledgerOf(person.grantId));
    // And the person sees it: the approval sits in their log.
    expect((await chainEvents(`s:${person.subjectId}`)).filter((e) => e.type === "grant.approved").map((e) => e.grant_id)).toEqual([person.grantId, selfGrant]);
  });

  it("12 agents: calendar addresses and company connectors cannot be pointed at private hosts", async () => {
    const calls: unknown[][] = [];
    const reply = { fn: async (): Promise<Response> => { throw new Error("the network is not available in tests"); } };
    vi.stubGlobal("fetch", (...args: unknown[]) => { calls.push(args); return reply.fn(); });

    const { api_key } = await makeApp("personal", {}, [ORIGIN]);
    const lt = await api.linkToken(api_key, { subject: "ssrf-12", operations: ["find_slots"], origin: ORIGIN });
    const token: string = lt.json.link_token, subjectId: string = lt.json.subject_id;

    const feeds = [
      // not https
      "http://calendar.google.com/calendar/ical/x/basic.ics", "ftp://calendar.google.com/x.ics", "file:///etc/passwd", "gopher://127.0.0.1:6379/_INFO", "data:text/calendar,BEGIN:VCALENDAR", "javascript:alert(1)", "", "not a url", "//calendar.google.com/x.ics",
      // IP literals, in every spelling
      "https://169.254.169.254/latest/meta-data/iam/security-credentials/", "https://127.0.0.1/cal.ics", "https://127.0.0.1:8080/cal.ics", "https://[::1]/cal.ics", "https://[::ffff:169.254.169.254]/x", "https://[fd00::1]/x", "https://[fe80::1]/x",
      "https://2130706433/cal.ics", "https://0x7f000001/cal.ics", "https://017700000001/cal.ics", "https://0x7f.0.0.1/x", "https://127.1/x", "https://0/x", "https://0.0.0.0/x", "https://10.0.0.5/x", "https://172.16.0.9/x", "https://192.168.1.1/x", "https://100.100.100.200/x",
      // names for private places
      "https://localhost/cal.ics", "https://LOCALHOST/cal.ics", "https://localhost:3210/api/health", "https://localhost./cal.ics", "https://app.localhost/x", "https://calendar.internal/x.ics", "https://metadata.google.internal/computeMetadata/v1/",
      "https://metadata.google.internal./computeMetadata/v1/", "https://intranet/cal.ics", "https://printer.local/x", "https://nas.lan/x", "https://db.corp/x", "https://kubernetes.default.svc/x",
      // credentials in the address
      "https://user:pass@calendar.google.com/x.ics", "https://user@calendar.google.com/x.ics", "https://calendar.google.com@evil.example/x.ics", "https://calendar.google.com:pw@127.0.0.1/x.ics",
      // hosts that are not calendar providers, including look-alikes
      "https://evil.example/cal.ics", "https://calendar.google.com.evil.example/x.ics", "https://evilicloud.com/x.ics", "https://notfastmail.com/x.ics", "https://zoho.com.evil.example/x", "https://evil.example/calendar.google.com/x.ics",
      "https://evil.example/?h=calendar.google.com", "https://evil.example#calendar.google.com", "https://google.com/x.ics", "https://xcalendar.google.com/x.ics", "https://calendar.google.com.evil.example./x.ics",
      // webcal
      "webcal://evil.example/cal.ics", "WEBCAL://evil.example/cal.ics", "webcal://127.0.0.1/cal.ics", "webcal://localhost/cal.ics", "webcal://169.254.169.254/latest/meta-data/", "webcal:https://evil.example/x", "webcals://evil.example/x",
    ];
    for (const url of feeds) {
      let error: unknown = null;
      try { await addFeed(subjectId, url, TZ); } catch (e) { error = e; }
      expect(error, `addFeed accepted ${url}`).toBeInstanceOf(RelayError);
      expect(["invalid_url", "blocked_host"], url).toContain((error as RelayError).code);
      const r = await api.addSource(token, { kind: "calendar_feed", url });
      expect(r.status, url).toBe(400);
      expect(["invalid_url", "blocked_host"], url).toContain(r.json.error.code);
      expect(calls.length, `a request was made for ${url}`).toBe(0);
    }
    expect(await count("connections", "owner = $1", [`sub:${subjectId}`])).toBe(0);

    // Control: an allowed provider is fetched (through the stub), over https, without following redirects.
    reply.fn = async () => new Response("BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", { status: 200 });
    expect(await fetchFeed("webcal://calendar.google.com/calendar/ical/abc/basic.ics", TZ)).toEqual([]);
    expect(calls).toHaveLength(1);
    expect(String(calls[0][0])).toBe("https://calendar.google.com/calendar/ical/abc/basic.ics");
    expect((calls[0][1] as RequestInit).redirect).toBe("error");
    // A provider that answers with a redirect or an error is not stored.
    reply.fn = async () => { throw new TypeError("redirect mode is set to error"); };
    await expect(addFeed(subjectId, "https://calendar.google.com/calendar/ical/abc/basic.ics", TZ)).rejects.toMatchObject({ code: "feed_unreachable" });
    reply.fn = async () => new Response("<html>login</html>", { status: 200 });
    await expect(addFeed(subjectId, "https://calendar.google.com/calendar/ical/abc/basic.ics", TZ)).rejects.toMatchObject({ code: "feed_unreachable" });
    expect(await count("connections", "owner = $1", [`sub:${subjectId}`])).toBe(0);
    calls.length = 0;

    // --- company connectors ---
    const refused = (input: unknown) => {
      try { validateCompanySecret(input); } catch (e) { return e instanceof RelayError && ["invalid_url", "blocked_host", "invalid_connector"].includes(e.code); }
      return false;
    };
    expect(validateCompanySecret({ type: "rest", base_url: "https://api.example.com/v1/" })).toEqual({ type: "rest", base_url: "https://api.example.com/v1" });
    expect(validateCompanySecret({ type: "postgres", url: "postgres://reader:pw@db.example.com:5432/app" })).toEqual({ type: "postgres", url: "postgres://reader:pw@db.example.com:5432/app" });
    const rest = [
      "http://api.example.com", "https://127.0.0.1/api", "https://127.0.0.1:8443", "https://10.1.2.3", "https://192.168.0.10/api", "https://169.254.169.254/latest", "https://[::1]:8443", "https://[::ffff:10.0.0.1]",
      "https://2130706433", "https://0x7f.1", "https://localhost:8443", "https://localhost", "https://localhost./", "https://localhost.:8443/api", "https://service.internal/api", "https://service.internal./api",
      "https://metadata.google.internal./", "https://intranet", "https://nas.lan", "https://printer.local./", "https://user:pw@api.example.com", "ftp://api.example.com", "", "api.example.com",
    ];
    for (const base_url of rest) expect.soft(refused({ type: "rest", base_url }), `FINDING: REST connector accepted ${base_url}`).toBe(true);
    const postgres = [
      "postgres://u:p@127.0.0.1:5432/db", "postgres://u:p@localhost/db", "postgres://u:p@localhost:5432/db", "postgresql://u:p@db.internal:5432/app", "postgres://u:p@10.0.0.7/db", "postgres://u:p@192.168.1.20/db",
      "postgres://u:p@[::1]/db", "postgres://u:p@169.254.169.254/db", "postgres://127.0.0.1/db", "postgres://u:p@/db", "postgres:///db", "postgres://u:p@postgres/db", "mysql://u:p@db.example.com/db", "",
      "postgres://u:p@localhost./db", "postgres://u:p@db.internal./app", "postgres://u:p@LOCALHOST/db", "postgres://u:p@db.example.com%2elocal/app", "postgres://u:p@%6cocalhost/db",
      // short spellings of an IP address, which the operating system still resolves
      "postgres://u:p@127.1/db", "postgres://u:p@10.1/db", "postgres://u:p@127.0.1/db", "postgres://u:p@169.254.43518/db", "postgres://u:p@0177.1/db",
      // the driver takes the host from these, not from the part Relay checks
      "postgres://u:p@db.example.com/app?host=127.0.0.1", "postgres://u:p@db.example.com/app?host=localhost", "postgres://u:p@db.example.com/app?host=/var/run/postgresql", "postgres://u:p@db.example.com/app?host=169.254.169.254&port=80",
      "postgres://u:p@db.example.com,localhost/app", "postgres://u:p@db.example.com,localhost:5432/app", "postgres://u:p@db.example.com:5432,metadata/app",
    ];
    for (const url of postgres) expect.soft(refused({ type: "postgres", url }), `FINDING: database connector accepted ${url} at registration`).toBe(true);
    for (const input of [null, {}, { type: "mongo", url: "mongodb://x" }, { type: "rest" }, { type: "postgres" }, { type: "rest", base_url: "https://api.example.com", header_name: "X Bad\r\nHost", header_value: "x" }, { type: "rest", base_url: "https://api.example.com", header_name: "Authorization", header_value: 5 }])
      expect(refused(input), JSON.stringify(input)).toBe(true);
    expect(calls).toHaveLength(0);
  });
});
