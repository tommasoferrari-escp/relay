import { beforeAll, describe, expect, it } from "vitest";
import { createPolicyGrant, getGrant } from "@/lib/apps";
import { type EventRow, appendEvent, verifyChain } from "@/lib/audit";
import { receiptState } from "@/lib/connect";
import { canonical, sha256 } from "@/lib/crypto";
import { q } from "@/lib/db";
import { ensureDemo } from "@/lib/demo";
import { runOperation } from "@/lib/engine";
import { fresh, makeApp } from "../helpers";
import { answersOf, type Res, TZ, api, candidateSet, chainEvents, consentOverHttp, count, dayIn, grantEvents, ledgerOf, orderCheck, personalTotal, profileForm, toolCall } from "./util";

const ORIGIN = "https://app.example";
const sameAnswer = (a: Res, b: Res, what: string) => {
  expect(a.status, what).toBe(b.status);
  expect(a.json, what).toEqual(b.json);
};

describe("isolation and audit", () => {
  beforeAll(async () => { await fresh(); await ensureDemo(); });

  it("13 isolation: one app cannot use another app's grant, link token, receipt or config, and cannot tell that they exist", async () => {
    const A = await makeApp("personal", { candidate_sets: { trips: candidateSet("t") } }, [ORIGIN]);
    const B = await makeApp("personal", { candidate_sets: { trips: candidateSet("t"), "b-only": candidateSet("b", 5, "Secret list of B") } }, ["https://b.example"]);
    const a = await consentOverHttp(A.api_key, { subject: "user-1", operations: ["rank_options"], origin: ORIGIN, candidate_sets: ["trips"] }, [{ kind: "documents_sample" }]);
    const b = await consentOverHttp(B.api_key, { subject: "user-1", operations: ["rank_options"], origin: "https://b.example", candidate_sets: ["trips", "b-only"] }, [{ kind: "documents_sample" }]);
    const bRun = await api.run(B.api_key, "rank_options", b.grantId, { candidate_set: "b-only", top_k: 2 });
    expect(bRun.status).toBe(200);
    const bToken = (await api.agentToken(B.api_key, b.grantId)).json.agent_token as string;
    const GHOST = "gr_doesNotExist0000";
    const input = { candidate_set: "trips", top_k: 1 };
    const stateOfB = async () => ({ grant: await q("select * from grants where id = $1", [b.grantId]), chain: (await chainEvents(`s:${b.subjectId}`)).length, ledger: await ledgerOf(b.grantId), answers: await answersOf(b.grantId) });
    const before = await stateOfB();

    // --- grant: engine ---
    const viaEngine = async (grantId: string) => runOperation({ app: A.app, grantId, operation: "rank_options", input, channel: "api" }).then(() => null, (e) => ({ code: e.code, status: e.status, message: e.message }));
    expect(await viaEngine(b.grantId)).toEqual({ code: "grant_not_found", status: 404, message: expect.any(String) });
    expect(await viaEngine(b.grantId)).toEqual(await viaEngine(GHOST));
    // --- grant: every HTTP route that takes a grant id ---
    for (const [what, attempt] of [
      ["run", (id: string) => api.run(A.api_key, "rank_options", id, input)],
      ["run a cached question", (id: string) => api.run(A.api_key, "rank_options", id, { candidate_set: "b-only", top_k: 2 })],
      ["read", (id: string) => api.grant(A.api_key, id)],
      ["revoke", (id: string) => api.revokeGrant(A.api_key, id)],
      ["mint an agent token", (id: string) => api.agentToken(A.api_key, id)],
    ] as const) {
      const theirs = await attempt(b.grantId), missing = await attempt(GHOST);
      expect(theirs.status, what).toBe(404);
      expect(theirs.json.error.code, what).toBe("grant_not_found");
      sameAnswer(theirs, missing, what);
    }
    // --- receipt ---
    const receipt = await api.receipt(A.api_key, bRun.json.receipt_id);
    expect(receipt.status).toBe(404);
    expect(receipt.json.error.code).toBe("receipt_not_found");
    sameAnswer(receipt, await api.receipt(A.api_key, "ev_doesNotExist0000"), "receipt");
    expect((await api.receipt(B.api_key, bRun.json.receipt_id)).status).toBe(200);
    // the person's receipt link of one app does not open grants of the other
    const crossRevoke = await api.receiptRevoke(a.receiptToken, b.grantId);
    expect(crossRevoke.status).toBe(404);
    sameAnswer(crossRevoke, await api.receiptRevoke(a.receiptToken, GHOST), "revoke through a receipt link");
    // --- config ---
    const config = await api.getConfig(A.api_key);
    expect(config.text).not.toContain("b-only");
    expect(config.text).not.toContain("Secret list of B");
    const strip = (r: Res, id: string) => ({ status: r.status, body: JSON.parse(r.text.split(id).join("<id>")) });
    expect(strip(await api.linkToken(A.api_key, { subject: "user-2", operations: ["rank_options"], origin: ORIGIN, candidate_sets: ["b-only"] }), "b-only"))
      .toEqual(strip(await api.linkToken(A.api_key, { subject: "user-2", operations: ["rank_options"], origin: ORIGIN, candidate_sets: ["ghost"] }), "ghost"));
    const theirSet = await api.run(A.api_key, "rank_options", a.grantId, { candidate_set: "b-only", top_k: 1 });
    expect(theirSet.status).toBe(404);
    expect(theirSet.json.error.code).toBe("unknown_candidate_set");
    sameAnswer(theirSet, await api.run(A.api_key, "rank_options", a.grantId, { candidate_set: "ghost", top_k: 1 }), "candidate set");
    const aToken = (await api.agentToken(A.api_key, a.grantId)).json.agent_token as string;
    expect((await api.mcp(aToken, "tools/list")).text).not.toContain("b-only");
    expect((await toolCall(aToken, "rank_options", { candidate_set: "b-only", top_k: 1 })).json.result.content[0].text).toMatch(/^unknown_candidate_set/);
    // Nothing A did left a trace on B: same grant row, same log, same budget, token still alive.
    expect(await stateOfB()).toEqual(before);
    expect((await api.mcp(bToken, "tools/list")).status).toBe(200);
    expect((await api.grant(B.api_key, b.grantId)).json.status).toBe("active");

    // --- link token and subject: the same person id in two apps is two unrelated people ---
    expect(a.subjectId).not.toBe(b.subjectId);
    const aLink = await api.linkToken(A.api_key, { subject: "user-1", operations: ["find_slots"], origin: ORIGIN });
    const bLink = await api.linkToken(B.api_key, { subject: "user-1", operations: ["find_slots"], origin: "https://b.example" });
    expect((await api.addSource(bLink.json.link_token, { kind: "calendar_sample" })).status).toBe(201);
    const aState = await api.connect(aLink.json.link_token);
    expect(aState.json.needed).toEqual([{ kind: "calendar", connected: [] }]); // B's calendar is not there for A
    expect((await api.approve(aLink.json.link_token)).json.error.code).toBe("missing_source");
    // B's link token is no use as any of A's credentials
    for (const r of [await api.run(A.api_key, "find_slots", bLink.json.link_token, {}), await api.grant(A.api_key, bLink.json.link_token), await api.mcp(bLink.json.link_token, "tools/list")]) expect([401, 404]).toContain(r.status);
    await api.deny(bLink.json.link_token);
    expect((await api.grant(B.api_key, b.grantId)).json.status).toBe("active");

    // --- company mode: a registered query must not reach another tenant's rows through the sample connector ---
    const spy = await makeApp("company", {});
    const cross = `select count(*)::int as n from demo_orders, apps where apps.id = '${B.app.id}' and apps.config::text like '%Secret list of B%'`;
    const put = await api.putConfig(spy.api_key, { aggregates: { peek: { title: "Peek", kind: "company", connector: "sample", query: cross, buckets: [1, 2], min_group: 1 } } });
    expect.soft(put.status, "FINDING: a company app registered a sample-connector query that joins Relay's own apps table").toBe(400);
    if (put.status === 200) {
      const policy = await createPolicyGrant({ ...spy.app, config: (await q("select config from apps where id = $1", [spy.app.id]))[0].config }, { label: "peek", operations: ["aggregate"] });
      const peek = await api.run(spy.api_key, "aggregate", policy.id, { aggregate: "peek" });
      expect.soft(peek.status === 200 && peek.json.result.bucket === 2, "FINDING: the answer tells one tenant what is inside another tenant's config").toBe(false);
    }
  });

  it("14 audit: editing, deleting or reordering any log entry is detected", async () => {
    const body = (e: EventRow) => canonical({ id: e.id, ts: e.ts, type: e.type, app_id: e.app_id, grant_id: e.grant_id, operation: e.operation, detail: e.detail });
    let n = 0;
    /** A fresh six-entry chain per case, so each tampering is judged on its own. */
    async function chain(): Promise<string> {
      const name = `t:case-${++n}`;
      for (let i = 1; i <= 6; i++) await appendEvent({ chain: name, type: i % 2 ? "operation.released" : "operation.refused", app_id: "app_x", grant_id: "gr_x", operation: "find_slots", detail: { i, output: { slots: [] }, bits: 15.75 } });
      expect(await verifyChain(name)).toMatchObject({ ok: true, length: 6 });
      return name;
    }
    const cases: [string, number, (c: string) => Promise<unknown>][] = [
      ["detail edited", 3, (c) => q(`update events set detail = '{"i":3,"output":{"slots":[]},"bits":1}'::jsonb where chain = $1 and seq = 3`, [c])],
      ["a key added to detail", 5, (c) => q(`update events set detail = detail || '{"note":"x"}'::jsonb where chain = $1 and seq = 5`, [c])],
      ["ts edited", 2, (c) => q("update events set ts = ts - 86400000 where chain = $1 and seq = 2", [c])],
      ["ts edited by one millisecond", 6, (c) => q("update events set ts = ts + 1 where chain = $1 and seq = 6", [c])],
      ["type edited", 4, (c) => q("update events set type = 'operation.released' where chain = $1 and seq = 4", [c])],
      ["operation edited", 1, (c) => q("update events set operation = 'profile' where chain = $1 and seq = 1", [c])],
      ["grant id edited", 3, (c) => q("update events set grant_id = 'gr_other' where chain = $1 and seq = 3", [c])],
      ["app id edited", 3, (c) => q("update events set app_id = null where chain = $1 and seq = 3", [c])],
      ["event id edited", 2, (c) => q("update events set id = 'ev_forged' where chain = $1 and seq = 2", [c])],
      ["hash replaced", 5, (c) => q("update events set hash = $2 where chain = $1 and seq = 5", [c, "f".repeat(64)])],
      ["previous hash replaced", 4, (c) => q("update events set prev_hash = $2 where chain = $1 and seq = 4", [c, "0".repeat(64)])],
      ["hashes of two entries swapped", 2, async (c) => {
        const [r2, r3] = await q<EventRow>("select * from events where chain = $1 and seq in (2,3) order by seq", [c]);
        await q("update events set hash = $2 where chain = $1 and seq = 2", [c, r3.hash]);
        await q("update events set hash = $2 where chain = $1 and seq = 3", [c, r2.hash]);
      }],
      ["first entry deleted", 1, (c) => q("delete from events where chain = $1 and seq = 1", [c])],
      ["middle entry deleted", 3, (c) => q("delete from events where chain = $1 and seq = 3", [c])],
      ["middle entry deleted and the rest renumbered", 3, async (c) => {
        await q("delete from events where chain = $1 and seq = 3", [c]);
        for (const s of [4, 5, 6]) await q("update events set seq = $2 where chain = $1 and seq = $3", [c, s - 1, s]);
      }],
      ["two entries reordered", 2, async (c) => {
        await q("update events set seq = 99 where chain = $1 and seq = 2", [c]);
        await q("update events set seq = 2 where chain = $1 and seq = 3", [c]);
        await q("update events set seq = 3 where chain = $1 and seq = 99", [c]);
      }],
      ["an entry moved in from another chain", 3, async (c) => {
        const other = await chain();
        const row = (await q<EventRow>("select * from events where chain = $1 and seq = 3", [other]))[0];
        await q("update events set id = $2, ts = $3, detail = $4::text::jsonb, hash = $5, prev_hash = $6 where chain = $1 and seq = 3", [c, `${row.id}x`, row.ts, JSON.stringify(row.detail), row.hash, row.prev_hash]);
      }],
      ["a forged entry appended with a made-up hash", 7, (c) => q("insert into events (chain, seq, id, ts, type, app_id, grant_id, operation, detail, prev_hash, hash) values ($1, 7, 'ev_fake', $2, 'grant.revoked', 'app_x', 'gr_x', null, '{}'::jsonb, $3, $3)", [c, Date.now(), "a".repeat(64)])],
    ];
    for (const [name, brokenAt, tamper] of cases) {
      const c = await chain();
      await tamper(c);
      const v = await verifyChain(c);
      expect(v.ok, name).toBe(false);
      expect(v.broken_at, name).toBe(brokenAt);
      expect(v.head, name).toBeUndefined();
    }

    // The same on a real log: a person's chain written by the engine, checked the way their receipts page checks it.
    const { api_key } = await makeApp("personal", {}, [ORIGIN]);
    const p = await consentOverHttp(api_key, { subject: "audit-14", operations: ["find_slots"], origin: ORIGIN }, [{ kind: "calendar_sample" }]);
    for (const off of [1, 2, 3]) expect((await api.run(api_key, "find_slots", p.grantId, { date_from: dayIn(off), window_days: 3, slot_minutes: 60 })).status).toBe(200);
    const real = `s:${p.subjectId}`;
    const rows = await chainEvents(real);
    expect((await receiptState(p.receiptToken)).log).toMatchObject({ ok: true, length: rows.length, head: rows.at(-1)!.hash });
    const target = rows.find((r) => r.type === "operation.released")!;
    await q("update events set detail = jsonb_set(detail, '{output}', '{\"slots\":[]}'::jsonb) where id = $1", [target.id]);
    expect((await receiptState(p.receiptToken)).log).toMatchObject({ ok: false, broken_at: target.seq });
    await q("update events set detail = $2::text::jsonb where id = $1", [target.id, JSON.stringify(target.detail)]);
    expect((await verifyChain(real)).ok).toBe(true);

    // --- tampering by someone who can write the table and knows how the log is built, but does not hold the master key ---
    const head = (c: string) => q<{ seq: number; hash: string; mac: string }>("select seq, hash, mac from chain_heads where chain = $1", [c]).then((r) => r[0]);
    // hide the most recent operations by deleting the newest entries
    const truncated = await chain();
    await q("delete from events where chain = $1 and seq >= 5", [truncated]);
    expect(await verifyChain(truncated)).toMatchObject({ ok: false, broken_at: 5 });
    // ... and remove the head record too
    const headless = await chain();
    await q("delete from events where chain = $1 and seq >= 5", [headless]);
    await q("delete from chain_heads where chain = $1", [headless]);
    expect((await verifyChain(headless)).ok).toBe(false);
    // ... or point the head at the new last entry (its seal cannot be recomputed without the key)
    const repointed = await chain();
    await q("delete from events where chain = $1 and seq >= 5", [repointed]);
    const last = (await chainEvents(repointed)).at(-1)!;
    await q("update chain_heads set seq = $2, hash = $3 where chain = $1", [repointed, last.seq, last.hash]);
    expect((await verifyChain(repointed)).ok).toBe(false);
    await q("update chain_heads set mac = $2 where chain = $1", [repointed, sha256(`${repointed}|${last.seq}|${last.hash}`)]);
    expect((await verifyChain(repointed)).ok).toBe(false);
    // ... or borrow the head of another chain that happens to be the right length
    const borrower = await chain(), donor = await chain();
    await q("delete from events where chain = $1 and seq >= 5", [donor]);
    const donorHead = await head(borrower);
    await q("update chain_heads set seq = $2, hash = $3, mac = $4 where chain = $1", [donor, donorHead.seq, donorHead.hash, donorHead.mac]);
    expect((await verifyChain(donor)).ok).toBe(false);
    // rewrite an old entry and re-seal everything after it with a plain hash
    const rewritten = await chain();
    const all = await q<EventRow>("select * from events where chain = $1 order by seq", [rewritten]);
    let prev = all[1].hash;
    for (const r of all.slice(2)) {
      if (r.seq === 3) r.detail = { ...r.detail, output: { slots: ["rewritten"] }, bits: 0 };
      const hash = sha256(prev + body(r));
      await q("update events set detail = $3::jsonb, prev_hash = $4, hash = $5 where chain = $1 and seq = $2", [rewritten, r.seq, JSON.stringify(r.detail), prev, hash]);
      prev = hash;
    }
    await q("update chain_heads set hash = $2 where chain = $1", [rewritten, prev]);
    expect(await verifyChain(rewritten)).toMatchObject({ ok: false, broken_at: 3 });
    // an entry copied from another chain to the end, with the head moved along
    const grown = await chain(), source = await chain();
    const stolen = (await chainEvents(source))[0];
    await q("insert into events (chain, seq, id, ts, type, app_id, grant_id, operation, detail, prev_hash, hash) values ($1, 7, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)",
      [grown, `${stolen.id}c`, stolen.ts, stolen.type, stolen.app_id, stolen.grant_id, stolen.operation, JSON.stringify(stolen.detail), (await head(grown)).hash, stolen.hash]);
    expect((await verifyChain(grown)).ok).toBe(false);
  });

  it("documented limit: putting a whole log and its head back to an earlier saved state is not detected without an outside witness", async () => {
    // This asserts today's behaviour on purpose. lib/audit.ts states the limit; closing it needs a copy of the head kept outside the database.
    const name = "t:rollback";
    for (let i = 1; i <= 3; i++) await appendEvent({ chain: name, type: "operation.released", detail: { i } });
    const savedHead = (await q("select * from chain_heads where chain = $1", [name]))[0];
    for (let i = 4; i <= 6; i++) await appendEvent({ chain: name, type: "operation.released", detail: { i } });
    expect(await verifyChain(name)).toMatchObject({ ok: true, length: 6 });
    await q("delete from events where chain = $1 and seq > 3", [name]);
    await q("update chain_heads set seq = $2, hash = $3, mac = $4 where chain = $1", [name, savedHead.seq, savedHead.hash, savedHead.mac]);
    expect(await verifyChain(name)).toMatchObject({ ok: true, length: 3 }); // the three newest entries are gone and nothing notices
    // The same limit in its simplest form: the earliest state of every log is "empty", and that state needs no saved copy.
    await q("delete from events where chain = $1", [name]);
    await q("delete from chain_heads where chain = $1", [name]);
    expect(await verifyChain(name)).toMatchObject({ ok: true, length: 0 });
  });

  it("15 isolation: expired and revoked grants are refused at the first step, for every operation and over MCP", async () => {
    const P = await makeApp("personal", { candidate_sets: { trips: candidateSet("t") }, aggregates: { spend: personalTotal("all", [1000, 2000, 3000]) }, profiles: { basics: profileForm() } }, [ORIGIN]);
    const C = await makeApp("company", { checks: { order: orderCheck(3) }, aggregates: { orders: { title: "Orders", kind: "company", connector: "sample", query: "select count(*)::int as n from demo_orders", buckets: [5, 50], min_group: 1 } } });
    const personOps: [string, unknown, unknown][] = [
      ["find_slots", { date_from: dayIn(1), window_days: 7, slot_minutes: 60 }, { date_from: "tomorrow" }],
      ["rank_options", { candidate_set: "trips", top_k: 2 }, { candidate_set: "trips", top_k: 99 }],
      ["aggregate", { aggregate: "spend" }, { aggregate: "SPEND!" }],
      ["profile", { profile: "basics" }, {}],
    ];
    const companyOps: [string, unknown, unknown][] = [["check", { check: "order", params: { order_id: "NW-1001" } }, { check: "order" }], ["aggregate", { aggregate: "orders" }, { nope: 1 }]];
    const newPerson = (subject: string) => consentOverHttp(P.api_key, { subject, operations: personOps.map((o) => o[0]), origin: ORIGIN, candidate_sets: ["trips"], aggregates: ["spend"], profiles: ["basics"] },
      [{ kind: "calendar_sample" }, { kind: "documents_sample" }, { kind: "transactions_sample" }], { days: 30, timezone: TZ, facts: { basics: { "attr-1": "opt-1" } } });

    /** Use the grant, end it, then show every door is shut. `end` revokes or expires; `code` is the refusal expected. */
    async function scenario(name: string, key: string, grantId: string, ops: [string, unknown, unknown][], chainName: string, end: () => Promise<unknown>, code: "grant_revoked" | "grant_expired", owner?: string) {
      const agent = (await api.agentToken(key, grantId)).json.agent_token as string;
      const good: Record<string, unknown> = {};
      for (const [op, input] of ops) {
        const r = await api.run(key, op, grantId, input);
        expect(r.status, `${name} ${op} before`).toBe(200);
        good[op] = r.json.result;
      }
      expect((await toolCall(agent, ops[0][0], ops[0][1])).json.result.isError).toBe(false);
      const ledger = await ledgerOf(grantId), released = (await grantEvents(grantId, "operation.released")).length, answers = await answersOf(grantId);
      const logBefore = (await chainEvents(chainName)).length;

      await end();

      let refusals = 0;
      for (const [op, input, invalid] of ops) {
        // the very next call, with a question that was answered a moment ago and still sits in the cache
        const cached = await api.run(key, op, grantId, input);
        // then a new question, and a request that does not even fit the contract: the grant check comes before all of it
        const fresh_ = await api.run(key, op, grantId, op === "find_slots" ? { date_from: dayIn(2), window_days: 3, slot_minutes: 30 } : op === "rank_options" ? { candidate_set: "trips", top_k: 1 } : input);
        const malformed = await api.run(key, op, grantId, invalid);
        for (const r of [cached, fresh_, malformed]) {
          expect(r.status, `${name} ${op}`).toBe(403);
          expect(r.json.error.code, `${name} ${op}`).toBe(code);
          expect(Object.keys(r.json), `${name} ${op}`).toEqual(["error"]);
          expect(r.text).not.toContain(JSON.stringify(good[op]));
          refusals++;
        }
      }
      // with the sources gone the answer is still about the grant, so no source was looked at
      if (owner) {
        await q("delete from connections where owner = $1", [owner]);
        for (const [op, input] of ops) { expect((await api.run(key, op, grantId, input)).json.error.code, `${name} ${op} without sources`).toBe(code); refusals++; }
      }
      // over MCP
      for (const [op, input] of ops) {
        const r = await toolCall(agent, op, input);
        if (r.status === 401) { expect(r.json.result).toBeUndefined(); continue; } // the token died with the grant
        expect(r.status, `${name} ${op} over MCP`).toBe(200);
        expect(r.json.result.isError, `${name} ${op} over MCP`).toBe(true);
        expect(r.json.result.content[0].text, `${name} ${op} over MCP`).toMatch(new RegExp(`^${code}`));
        expect(r.json.result.structuredContent).toBeUndefined();
        refusals++;
      }
      // a dead grant cannot be given a new agent token
      const mint = await api.agentToken(key, grantId);
      expect(mint.status, name).toBe(403);
      expect(mint.json.agent_token).toBeUndefined();

      expect(await ledgerOf(grantId), name).toEqual(ledger);
      expect((await grantEvents(grantId, "operation.released")).length, name).toBe(released);
      expect(await answersOf(grantId), name).toBe(answers);
      // every refusal is in the log that belongs to this grant
      const added = (await chainEvents(chainName)).slice(logBefore).filter((e) => e.type === "operation.refused");
      expect(added.length, name).toBe(refusals);
      for (const e of added) { expect(e.detail.code, name).toBe(code); expect(e.grant_id).toBe(grantId); }
      expect((await verifyChain(chainName)).ok).toBe(true);
      return agent;
    }

    // --- revoked by the person, from their receipts page ---
    const p1 = await newPerson("revoked-15");
    const dead = await scenario("revoked by the person", P.api_key, p1.grantId, personOps, `s:${p1.subjectId}`, async () => expect((await api.receiptRevoke(p1.receiptToken, p1.grantId)).status).toBe(200), "grant_revoked", `sub:${p1.subjectId}`);
    expect((await api.mcp(dead, "tools/list")).status).toBe(401);
    const page = await receiptState(p1.receiptToken);
    expect(page.grants.find((g) => g.id === p1.grantId)!.status).toBe("revoked");
    expect(page.events.filter((e) => e.type === "operation.refused" && e.detail.code === "grant_revoked").length).toBeGreaterThanOrEqual(personOps.length);
    expect(page.events.some((e) => e.type === "grant.revoked" && e.detail.by === "person")).toBe(true);
    expect(page.log.ok).toBe(true);
    // someone else's receipt link, or a made-up one, cannot revoke
    const p2 = await newPerson("bystander-15");
    for (const r of [await api.receiptRevoke(p1.receiptToken, p2.grantId), await api.receiptRevoke(`rr_${"x".repeat(43)}`, p2.grantId), await api.receiptRevoke(p2.grantId, p2.grantId)]) expect(r.status).toBe(404);
    expect((await getGrant(p2.grantId))!.revoked_at).toBeNull();

    // --- expired ---
    await scenario("expired", P.api_key, p2.grantId, personOps, `s:${p2.subjectId}`, () => q("update grants set expires_at = $1 where id = $2", [Date.now() - 1, p2.grantId]), "grant_expired", `sub:${p2.subjectId}`);
    expect((await receiptState(p2.receiptToken)).grants.find((g) => g.id === p2.grantId)!.status).toBe("expired");
    expect((await api.grant(P.api_key, p2.grantId)).json.status).toBe("expired");

    // --- company policy grants: revoked by the app, and expired ---
    const policy1 = await createPolicyGrant(C.app, { label: "agent 1", operations: ["check", "aggregate"] });
    await scenario("policy revoked", C.api_key, policy1.id, companyOps, `a:${C.app.id}`, async () => expect((await api.revokeGrant(C.api_key, policy1.id)).json.status).toBe("revoked"), "grant_revoked");
    const policy2 = await createPolicyGrant(C.app, { label: "agent 2", operations: ["check", "aggregate"] });
    await scenario("policy expired", C.api_key, policy2.id, companyOps, `a:${C.app.id}`, () => q("update grants set expires_at = $1 where id = $2", [Date.now() - 1, policy2.id]), "grant_expired");
  });
});
