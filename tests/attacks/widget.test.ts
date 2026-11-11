import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { listSubjectGrants, receiptToken } from "@/lib/apps";
import { sha256 } from "@/lib/crypto";
import { q } from "@/lib/db";
import { ensureDemo } from "@/lib/demo";
import nextConfig from "@/next.config";
import { fresh, makeApp } from "../helpers";
import { TZ, api, browser, candidateSet, count, settle } from "./util";

const ROOT = path.resolve(import.meta.dirname, "../..");
const ORIGIN = "https://app.example";

describe("widget", () => {
  beforeAll(async () => { await fresh(); await ensureDemo(); });

  it("07 widget: forged, replayed, expired and cross-app link tokens are rejected", async () => {
    const { app, api_key } = await makeApp("personal", { candidate_sets: { trips: candidateSet("t") } }, [ORIGIN]);
    const other = await makeApp("personal", { candidate_sets: { trips: candidateSet("t") } }, ["https://other.example"]);
    const newLink = async (subject: string, operations = ["find_slots"]) => {
      const r = await api.linkToken(api_key, { subject, operations, origin: ORIGIN, candidate_sets: ["trips"] });
      expect(r.status).toBe(201);
      return r.json as { link_token: string; subject_id: string };
    };
    const grantsOf = async (subjectId: string) => (await listSubjectGrants(subjectId)).length;
    const jar = browser(); // the person's browser, for everything below
    const everyStep = async (token: string) => [await api.connect(token, jar), await api.addSource(token, { kind: "calendar_sample" }, jar), await api.propose(token, jar), await api.approve(token, undefined, jar), await api.deny(token, jar), await api.removeSource(token, "con_x", jar)];

    // --- forged: things that look like a link token, or are another kind of secret ---
    const real = await newLink("forge-07");
    const forged = [
      `rl_${randomBytes(32).toString("base64url")}`, "rl_", "", "rl_%", "undefined", real.link_token.slice(0, -1), `${real.link_token}x`, real.link_token.toUpperCase(),
      sha256(real.link_token), `rl_${sha256(real.link_token)}`, // the stored id is a hash and must not work as a token
      api_key, real.subject_id, receiptToken(real.subject_id), real.link_token.replace(/^rl_/, "rg_"), `rl_' or '1'='1`,
    ];
    const grantsBefore = await count("grants");
    for (const token of forged) {
      for (const r of await everyStep(token)) {
        expect(r.status, token).toBe(404);
        expect(r.json.error.code, token).toBe("link_not_found");
      }
    }
    expect(await count("grants")).toBe(grantsBefore);
    expect(await count("connections", "owner = $1", [`sub:${real.subject_id}`])).toBe(0);

    // --- approve without the required source ---
    const noSource = await api.approve(real.link_token, undefined, jar);
    expect(noSource.status).toBe(400);
    expect(noSource.json.error.code).toBe("missing_source");
    expect(await grantsOf(real.subject_id)).toBe(0);
    // one of two required sources is still not enough
    const two = await newLink("two-sources-07", ["find_slots", "rank_options"]);
    expect((await api.addSource(two.link_token, { kind: "calendar_sample" }, jar)).status).toBe(201);
    expect((await api.approve(two.link_token, undefined, jar)).json.error.code).toBe("missing_source");
    expect(await grantsOf(two.subject_id)).toBe(0);

    // --- replayed: a token works once ---
    expect((await api.addSource(real.link_token, { kind: "calendar_sample", timezone: TZ }, jar)).status).toBe(201);
    // a source connected in the person's browser does not count for a caller without that browser's cookie, or with another one
    for (const elsewhere of [undefined, browser(), { cookie: "relay_device=rd_guess" }, { cookie: `relay_device=${"x".repeat(40)}` }]) {
      const r = await api.approve(real.link_token, undefined, elsewhere);
      expect(r.status).toBe(400);
      expect(r.json.error.code).toBe("missing_source");
    }
    expect(await grantsOf(real.subject_id)).toBe(0);
    const first = await api.approve(real.link_token, undefined, jar);
    expect(first.status).toBe(201);
    for (const r of await everyStep(real.link_token)) {
      expect(r.status).toBe(403);
      expect(r.json.error.code).toBe("link_used");
    }
    expect(await grantsOf(real.subject_id)).toBe(1);
    // two approvals racing each other still produce one grant
    const race = await newLink("race-07");
    await api.addSource(race.link_token, { kind: "calendar_sample" }, jar);
    const both = await Promise.all([api.approve(race.link_token, undefined, jar), api.approve(race.link_token, undefined, jar), api.approve(race.link_token, undefined, jar)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 403, 403]);
    expect(await grantsOf(race.subject_id)).toBe(1);

    // --- expired ---
    const old = await newLink("expired-07");
    await api.addSource(old.link_token, { kind: "calendar_sample" }, jar);
    await q("update link_tokens set expires_at = $1 where id = $2", [Date.now() - 1000, sha256(old.link_token)]);
    for (const r of await everyStep(old.link_token)) {
      expect(r.status).toBe(403);
      expect(r.json.error.code).toBe("link_expired");
    }
    expect(await grantsOf(old.subject_id)).toBe(0);

    // --- an origin the app did not register ---
    const links = await count("link_tokens");
    for (const origin of ["https://evil.example", "https://app.example.evil.example", "http://app.example", "https://app.example:8443", "https://other.example", "javascript:alert(1)", "data:text/html,x", "https://app.example@evil.example"]) {
      const r = await api.linkToken(api_key, { subject: "origin-07", operations: ["find_slots"], origin });
      expect(r.status, origin).toBe(403);
      expect(r.json.error.code, origin).toBe("origin_not_registered");
      expect(r.json.link_token).toBeUndefined();
    }
    for (const origin of ["", "not a url", "null", "*", undefined]) expect((await api.linkToken(api_key, { subject: "origin-07", operations: ["find_slots"], origin })).status).toBe(400);
    expect(await count("link_tokens")).toBe(links);

    // --- a return address on another origin (the full-page flow would hand the grant id to that page) ---
    for (const return_url of ["https://evil.example/done", "https://app.example.evil.example/done", "http://app.example/done", "https://app.example:8443/done", "https://app.example@evil.example/done",
      "//evil.example/done", "/done", "javascript:alert(1)", "data:text/html,x", "", `${ORIGIN}/${"a".repeat(500)}`]) {
      const r = await api.linkToken(api_key, { subject: "return-07", operations: ["find_slots"], origin: ORIGIN, return_url });
      expect(r.status, return_url).toBe(400);
      expect(r.json.error.code, return_url).toBe("invalid_return_url");
      expect(r.json.link_token).toBeUndefined();
    }
    expect(await count("link_tokens")).toBe(links);
    const back = await api.linkToken(api_key, { subject: "return-07", operations: ["find_slots"], origin: ORIGIN, return_url: `${ORIGIN}/settings/relay?tab=1#frag` });
    expect(back.status).toBe(201);
    expect((await api.connect(back.json.link_token, jar)).json.return_url).toBe(`${ORIGIN}/settings/relay?tab=1`);
    await api.addSource(back.json.link_token, { kind: "calendar_sample" }, jar);
    // the approving browser cannot redirect the outcome somewhere else
    const sent = await api.approve(back.json.link_token, { days: 30, timezone: TZ, return_url: "https://evil.example/steal", origin: "https://evil.example" }, jar);
    expect(sent.status).toBe(201);
    expect(sent.json.return_url).toBe(`${ORIGIN}/settings/relay?tab=1`);
    expect(sent.json.origin).toBe(ORIGIN);

    // --- cross-app: a link made by one app only ever produces a grant for that app ---
    const mine = await newLink("cross-07");
    await api.addSource(mine.link_token, { kind: "calendar_sample" }, jar);
    const granted = await api.approve(mine.link_token, undefined, jar);
    expect(granted.status).toBe(201);
    expect(granted.json.origin).toBe(ORIGIN);
    const row = (await q<{ app_id: string }>("select app_id from grants where id = $1", [granted.json.grant_id]))[0];
    expect(row.app_id).toBe(app.id);
    for (const r of [await api.grant(other.api_key, granted.json.grant_id), await api.agentToken(other.api_key, granted.json.grant_id), await api.run(other.api_key, "find_slots", granted.json.grant_id, {})]) {
      expect(r.status).toBe(404);
      expect(r.json.error.code).toBe("grant_not_found");
    }
    // and the other app cannot start a consent that reports back to this app's page
    expect((await api.linkToken(other.api_key, { subject: "cross-07", operations: ["find_slots"], origin: ORIGIN })).json.error.code).toBe("origin_not_registered");
  });

  it("08 widget: receipt and console pages forbid framing; the approval window may only be framed by Relay's own origin", async () => {
    const rules = await nextConfig.headers!();
    const get = (headers: { key: string; value: string }[], key: string) => headers.filter((h) => h.key.toLowerCase() === key).map((h) => h.value);
    // The approval window shows as a dialog on Relay's own pages (the demos). No other site may frame it, so no other page can draw over the Allow button.
    const want: Record<string, { csp: string; xfo: string }> = {
      "/connect/:path*": { csp: "frame-ancestors 'self'", xfo: "SAMEORIGIN" },
      "/r/:path*": { csp: "frame-ancestors 'none'", xfo: "DENY" },
      "/console/:path*": { csp: "frame-ancestors 'none'", xfo: "DENY" },
    };
    for (const [source, w] of Object.entries(want)) {
      const rule = rules.filter((r) => r.source === source);
      expect(rule, source).toHaveLength(1);
      expect((rule[0] as { has?: unknown; missing?: unknown }).has ?? (rule[0] as { missing?: unknown }).missing, `${source} must apply unconditionally`).toBeUndefined();
      const h = rule[0].headers;
      const csp = get(h, "content-security-policy");
      expect(csp, source).toHaveLength(1);
      expect(csp[0].split(";").map((d) => d.trim().replace(/\s+/g, " ")), source).toContain(w.csp);
      expect(get(h, "x-frame-options").map((v) => v.toUpperCase()), source).toEqual([w.xfo]);
      expect(get(h, "referrer-policy"), source).toEqual(["no-referrer"]);
    }
    // No rule anywhere may allow framing by another origin, or loosen the referrer policy.
    for (const r of rules) {
      for (const v of get(r.headers, "x-frame-options")) expect(["DENY", "SAMEORIGIN"], r.source).toContain(v.toUpperCase());
      for (const v of get(r.headers, "referrer-policy")) expect(v, r.source).toBe("no-referrer");
      for (const v of get(r.headers, "content-security-policy")) {
        const fa = v.split(";").map((d) => d.trim().replace(/\s+/g, " ")).find((d) => d.startsWith("frame-ancestors"));
        expect(["frame-ancestors 'none'", "frame-ancestors 'self'"], r.source).toContain(fa);
      }
    }
  });

  it("09 widget: the browser SDK ignores spoofed postMessage events", async () => {
    const code = readFileSync(path.join(ROOT, "public/sdk/relay.js"), "utf8");
    const RELAY = "https://relay.example";
    function load(scriptSrc: string | null = `${RELAY}/sdk/relay.js`, pageOrigin = ORIGIN, search = "") {
      const listeners = new Set<(e: unknown) => void>();
      const timers = new Map<number, () => void>();
      const opened: string[] = [];
      const popup = { closed: false };
      const state = { popup: popup as { closed: boolean } | null };
      const assigned: string[] = [], replaced: string[] = [];
      let id = 0;
      const window: any = {
        location: { origin: pageOrigin, pathname: "/settings/relay", search, hash: "#top", assign: (url: string) => { assigned.push(url); } },
        history: { replaceState: (_s: unknown, _t: string, url: string) => { replaced.push(url); } },
        screen: { width: 1440, height: 900 },
        open: (url: string) => { opened.push(url); return state.popup; },
        addEventListener: (type: string, fn: (e: unknown) => void) => { if (type === "message") listeners.add(fn); },
        removeEventListener: (type: string, fn: (e: unknown) => void) => { if (type === "message") listeners.delete(fn); },
      };
      const sandbox = { window, document: { currentScript: scriptSrc ? { src: scriptSrc } : null }, URL, URLSearchParams, encodeURIComponent, setInterval: (fn: () => void) => { timers.set(++id, fn); return id; }, clearInterval: (t: number) => { timers.delete(t); } };
      vm.runInContext(code, vm.createContext(sandbox));
      return { Relay: window.Relay as { open: (o: unknown) => Promise<any>; completed: () => any; _accept: (e: unknown, origin: string, popup: unknown) => boolean; origin: string }, popup, state, opened, assigned, replaced, listeners, timers, send: (e: unknown) => { for (const fn of [...listeners]) fn(e); }, tick: () => { for (const fn of [...timers.values()]) fn(); } };
    }

    // --- Relay._accept ---
    const { Relay, popup } = load();
    expect(Relay.origin).toBe(RELAY); // taken from the script address, not from the page
    const good = { origin: RELAY, source: popup, data: { type: "relay:granted", grant_id: "gr_real" } };
    expect(Relay._accept(good, RELAY, popup)).toBe(true);
    const otherWindow = { closed: false };
    const spoofed: [string, unknown][] = [
      ["another origin", { ...good, origin: "https://evil.example" }],
      ["a look-alike origin", { ...good, origin: `${RELAY}.evil.example` }],
      ["the same host over http", { ...good, origin: "http://relay.example" }],
      ["the same host on another port", { ...good, origin: `${RELAY}:8443` }],
      ["the app's own origin", { ...good, origin: ORIGIN }],
      ["an opaque origin", { ...good, origin: "null" }],
      ["no origin", { source: popup, data: good.data }],
      ["the right origin from another window", { ...good, source: otherWindow }],
      ["the right origin from the page itself", { ...good, source: null }],
      ["the right origin with no source", { origin: RELAY, data: good.data }],
      ["a string payload", { ...good, data: "relay:granted" }],
      ["a JSON string payload", { ...good, data: JSON.stringify(good.data) }],
      ["a null payload", { ...good, data: null }],
      ["a number payload", { ...good, data: 1 }],
      ["no type", { ...good, data: { grant_id: "gr_x" } }],
      ["a type that is not text", { ...good, data: { type: { toString: () => "relay:granted" }, grant_id: "gr_x" } }],
      ["a foreign type", { ...good, data: { type: "granted", grant_id: "gr_x" } }],
      ["a type that only contains relay:", { ...good, data: { type: "x-relay:granted", grant_id: "gr_x" } }],
      ["a type in capitals", { ...good, data: { type: "RELAY:granted", grant_id: "gr_x" } }],
      ["nothing", null],
      ["undefined", undefined],
    ];
    for (const [name, event] of spoofed) expect(Relay._accept(event, RELAY, popup), name).toBe(false);

    // --- Relay.open: only a message that passes can end the flow as "granted" ---
    const page = load();
    let result: any;
    const pending = page.Relay.open({ linkToken: "rl_abc/../../evil?x=1#y" }).then((r) => (result = r));
    expect(page.opened).toHaveLength(1);
    expect(page.opened[0]).toBe(`${RELAY}/connect/${encodeURIComponent("rl_abc/../../evil?x=1#y")}`); // the token cannot change where the window goes
    expect(page.listeners.size).toBe(1);
    for (const [, event] of spoofed) page.send(event);
    page.send({ origin: RELAY, source: page.popup, data: { type: "relay:granted" } }); // no grant id
    page.send({ origin: RELAY, source: page.popup, data: { type: "relay:granted", grant_id: 42 } });
    page.send({ origin: RELAY, source: page.popup, data: { type: "relay:something-else", grant_id: "gr_x" } });
    page.tick(); // the window is still open
    await settle();
    expect(result, "a spoofed message ended the consent flow").toBeUndefined();
    expect(page.listeners.size).toBe(1);
    page.send({ origin: RELAY, source: page.popup, data: { type: "relay:granted", grant_id: "gr_real" } });
    await pending;
    expect(result).toEqual({ status: "granted", grant_id: "gr_real" });
    expect(page.listeners.size).toBe(0);
    expect(page.timers.size).toBe(0);

    // declined, closed and blocked windows are reported as such, never as granted
    const declined = load();
    const d = declined.Relay.open({ linkToken: "rl_x" });
    declined.send({ origin: "https://evil.example", source: declined.popup, data: { type: "relay:granted", grant_id: "gr_evil" } });
    declined.send({ origin: RELAY, source: declined.popup, data: { type: "relay:declined" } });
    expect(await d).toEqual({ status: "declined" });
    const closed = load();
    const c = closed.Relay.open({ linkToken: "rl_x" });
    closed.popup.closed = true;
    closed.tick();
    expect(await c).toEqual({ status: "closed" });
    closed.send({ origin: RELAY, source: closed.popup, data: { type: "relay:granted", grant_id: "gr_late" } });
    expect(await c).toEqual({ status: "closed" });
    const blocked = load();
    blocked.state.popup = null;
    await expect(blocked.Relay.open({ linkToken: "rl_x" })).rejects.toMatchObject({ message: "popup_blocked" });
    await expect(blocked.Relay.open({})).rejects.toMatchObject({ message: "linkToken is required" });

    // with an explicit baseUrl, that origin (and only that one) is trusted
    const custom = load(null);
    expect(custom.Relay.origin).toBe(ORIGIN);
    let customResult: any;
    void custom.Relay.open({ linkToken: "rl_x", baseUrl: "https://relay.other.example/some/path" }).then((r) => (customResult = r));
    expect(custom.opened[0].startsWith("https://relay.other.example/connect/")).toBe(true);
    custom.send({ origin: ORIGIN, source: custom.popup, data: { type: "relay:granted", grant_id: "gr_self" } });
    custom.send({ origin: RELAY, source: custom.popup, data: { type: "relay:granted", grant_id: "gr_old" } });
    await settle();
    expect(customResult).toBeUndefined();
    custom.send({ origin: "https://relay.other.example", source: custom.popup, data: { type: "relay:granted", grant_id: "gr_ok" } });
    await settle();
    expect(customResult).toEqual({ status: "granted", grant_id: "gr_ok" });

    // --- the full-page fallback: a blocked pop-up goes to the Relay origin and nowhere else, and never resolves by itself ---
    const full = load();
    full.state.popup = null;
    let fullResult: any = "pending";
    void full.Relay.open({ linkToken: "rl_x/../y", fallback: "redirect" }).then((r) => (fullResult = r), (e) => (fullResult = e));
    full.send({ origin: RELAY, source: null, data: { type: "relay:granted", grant_id: "gr_spoofed00" } });
    await settle();
    expect(full.assigned).toEqual([`${RELAY}/connect/${encodeURIComponent("rl_x/../y")}`]);
    expect(fullResult).toBe("pending");
    expect(full.listeners.size).toBe(0);
    // Relay.completed() reads the outcome from the address once and accepts only something shaped like a grant id.
    expect(load(undefined, ORIGIN, "").Relay.completed()).toBeNull();
    expect(load(undefined, ORIGIN, "?tab=1&relay_grant=gr_abcdefgh1234").Relay.completed()).toBeNull(); // no status, no outcome
    const ok = load(undefined, ORIGIN, "?tab=1&relay_status=granted&relay_grant=gr_abcdefgh1234");
    expect(ok.Relay.completed()).toEqual({ status: "granted", grant_id: "gr_abcdefgh1234" });
    expect(ok.replaced).toEqual(["/settings/relay?tab=1#top"]); // the grant id is taken out of the address bar
    for (const bad of ["", "gr_", "gr_short", "<script>alert(1)</script>", "gr_abcdefgh1234/../../x", "gr_abcdefgh1234?x=1", "rk_abcdefgh1234", " gr_abcdefgh1234", `gr_${"a".repeat(61)}`, "gr_abcdefgh1234\n"]) {
      const page2 = load(undefined, ORIGIN, `?relay_status=granted&relay_grant=${encodeURIComponent(bad)}`);
      const out = page2.Relay.completed();
      expect(out, bad).toEqual({ status: "declined" });
      expect(page2.replaced, bad).toEqual(["/settings/relay#top"]);
    }
    for (const status of ["declined", "closed", "GRANTED", "granted "]) expect(load(undefined, ORIGIN, `?relay_status=${encodeURIComponent(status)}&relay_grant=gr_abcdefgh1234`).Relay.completed(), status).toEqual({ status: "declined" });

    // The other end of the channel: the consent page must name the app's origin, never "*", when it reports back.
    const sources: string[] = [];
    const walk = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|js)$/.test(e.name)) sources.push(p); } };
    walk(path.join(ROOT, "app")); walk(path.join(ROOT, "public/sdk"));
    let posts = 0;
    for (const file of sources) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/postMessage\s*\(([^;]*)/g)) {
        posts++;
        expect(/,\s*["'`]\*["'`]/.test(m[1]), `${path.relative(ROOT, file)} posts to any origin`).toBe(false);
      }
    }
    expect(posts).toBeGreaterThan(0);
  });
});
