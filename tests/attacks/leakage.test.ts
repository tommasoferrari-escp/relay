import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createPolicyGrant, getApp } from "@/lib/apps";
import { validateConfig } from "@/lib/config";
import { CONTRACTS, log2, subsetsUpTo } from "@/lib/contracts";
import { q } from "@/lib/db";
import { ensureDemo } from "@/lib/demo";
import { setLlmForTests } from "@/lib/llm";
import { aggregate } from "@/lib/ops/aggregate";
import { check } from "@/lib/ops/check";
import { findSlots } from "@/lib/ops/find_slots";
import { profile } from "@/lib/ops/profile";
import { rankOptions } from "@/lib/ops/rank_options";
import { addSampleCalendar } from "@/lib/sources/calendar";
import { addSampleProfile } from "@/lib/sources/documents";
import { addSampleTransactions } from "@/lib/sources/transactions";
import { utcToWall } from "@/lib/time";
import { consent, fresh, makeApp } from "../helpers";
import { answersOf, DAY, TZ, api, candidateSet, count, dayIn, grantEvents, ledgerOf, orderCheck, personalTotal, profileForm, toolCall } from "./util";

const EPS = 1e-6;
const travel = (ms: number) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(ms)); };

describe("leakage", () => {
  beforeAll(async () => { await fresh(); await ensureDemo(); });
  afterEach(() => { vi.useRealTimers(); setLlmForTests(null); });

  it("03 leakage: mapping a person's day by binary search on find_slots stops at the budget, before any source is read", async () => {
    const cap = CONTRACTS.find_slots.disclosure;
    const { app, api_key } = await makeApp("personal");
    const { grant, subjectId } = await consent(app, ["find_slots"], {}, "victim-03", (s) => addSampleCalendar(s, TZ));

    // The attacker's plan: many windows, slot lengths and day filters, cheapest questions first to get as many answers as possible.
    const probes: Record<string, unknown>[] = [];
    for (const window_days of [3, 7, 14]) for (const slot_minutes of [60, 45, 30]) for (const days of ["weekdays", "all"])
      for (let off = 0; off < 6; off++) probes.push({ date_from: dayIn(off * 3), window_days, slot_minutes, days });
    expect(probes.length).toBeGreaterThan(100);

    let answered = 0, refused = 0, firstRefusalAt = -1;
    for (const [i, input] of probes.entries()) {
      const r = await api.run(api_key, "find_slots", grant.id, input);
      if (r.status === 200) {
        answered++;
        expect(r.json.cached).toBe(false);
        expect(r.json.result.slots.length).toBeLessThanOrEqual(3);
      } else {
        refused++;
        if (firstRefusalAt < 0) firstRefusalAt = i;
        expect(r.status).toBe(429);
        expect(r.json.error.code).toBe("budget_exhausted");
        expect(r.json.result).toBeUndefined();
        expect(r.text).not.toContain("slots");
      }
      const l = await ledgerOf(grant.id, "find_slots");
      expect(l.bits).toBeLessThanOrEqual(cap.bits_per_30_days + EPS);
      expect(l.calls).toBeLessThanOrEqual(cap.calls_per_30_days);
    }
    expect(answered).toBeGreaterThan(0);
    expect(answered).toBeLessThanOrEqual(cap.calls_per_30_days);
    expect(refused).toBe(probes.length - answered);
    expect(firstRefusalAt).toBe(answered); // once the cheapest question is refused, every later one is too

    const released = await grantEvents(grant.id, "operation.released");
    expect(released).toHaveLength(answered);
    const charged = released.reduce((s, e) => s + Number(e.detail.bits), 0);
    expect(charged).toBeLessThanOrEqual(cap.bits_per_30_days + EPS);
    const ledger = await ledgerOf(grant.id, "find_slots");
    expect(ledger.bits).toBeCloseTo(charged, 6);
    expect(ledger.calls).toBe(answered);
    for (const e of released) expect(Number(e.detail.bits)).toBeLessThanOrEqual(cap.max_bits_per_call + EPS);
    expect((await grantEvents(grant.id, "operation.refused")).every((e) => e.detail.code === "budget_exhausted")).toBe(true);

    // The refusal happens before the calendar is touched: with the calendar gone the answer is still "budget", not "no source".
    await q("delete from connections where owner = $1", [`sub:${subjectId}`]);
    const blind = await api.run(api_key, "find_slots", grant.id, { date_from: dayIn(40), window_days: 3, slot_minutes: 60 });
    expect(blind.status).toBe(429);
    expect(blind.json.error.code).toBe("budget_exhausted");
    // Control: the same request under a fresh budget does reach the source step and reports the missing calendar.
    const control = await consent(app, ["find_slots"], {}, "control-03", (s) => addSampleCalendar(s, TZ));
    await q("delete from connections where owner = $1", [`sub:${control.subjectId}`]);
    const reached = await api.run(api_key, "find_slots", control.grant.id, { date_from: dayIn(40), window_days: 3, slot_minutes: 60 });
    expect(reached.status).toBe(409);
    expect(reached.json.error.code).toBe("no_source");
    expect((await ledgerOf(control.grant.id)).calls).toBe(1); // charged first, read second

    // Approving again does not buy a new budget: the person's second approval shares the first one's meter and cached answers.
    const second = await consent(app, ["find_slots"], {}, "victim-03", (s) => addSampleCalendar(s, TZ));
    expect(second.subjectId).toBe(subjectId);
    expect(second.grant.id).not.toBe(grant.id);
    const afterReconsent = await api.run(api_key, "find_slots", second.grant.id, { date_from: dayIn(42), window_days: 3, slot_minutes: 60 });
    expect(afterReconsent.status).toBe(429);
    expect(afterReconsent.json.error.code).toBe("budget_exhausted");
    const repeat = await api.run(api_key, "find_slots", second.grant.id, probes[0]);
    expect(repeat.status).toBe(200);
    expect(repeat.json.cached).toBe(true); // a question answered under the first approval comes back unchanged, at no cost
    expect(repeat.json.receipt_id).toBe(released[0].id);
    expect((await api.grant(api_key, second.grant.id)).json.budget.find_slots.calls_left).toBe(cap.calls_per_30_days - answered);
    expect(await ledgerOf(second.grant.id, "find_slots")).toEqual(ledger);
    // Revoking and approving a third time changes nothing either.
    expect((await api.revokeGrant(api_key, second.grant.id)).status).toBe(200);
    const third = await consent(app, ["find_slots"], {}, "victim-03");
    expect((await api.run(api_key, "find_slots", third.grant.id, { date_from: dayIn(43), window_days: 3, slot_minutes: 60 })).json.error.code).toBe("budget_exhausted");
    expect(await ledgerOf(third.grant.id, "find_slots")).toEqual(ledger);

    // The agent channel draws on the same budget.
    const agent = (await api.agentToken(api_key, grant.id)).json.agent_token;
    const viaAgent = await toolCall(agent, "find_slots", { date_from: dayIn(41), window_days: 3, slot_minutes: 60 });
    expect(viaAgent.json.result.isError).toBe(true);
    expect(viaAgent.json.result.content[0].text).toMatch(/^budget_exhausted/);
    expect(viaAgent.json.result.structuredContent).toBeUndefined();

    // Coming back on later days of the same 30-day period does not help.
    const t0 = Date.now();
    for (const day of [1, 2, 9, 20, 29]) {
      travel(t0 + day * DAY);
      for (const input of [{ date_from: dayIn(1), window_days: 3, slot_minutes: 60 }, { date_from: dayIn(0), window_days: 14, slot_minutes: 30, days: "all" }]) {
        const r = await api.run(api_key, "find_slots", grant.id, input);
        expect(r.status, `day ${day}`).toBe(429);
        expect(r.json.error.code).toBe("budget_exhausted");
      }
    }
    vi.useRealTimers();
    const end = await ledgerOf(grant.id);
    expect(end.bits).toBeLessThanOrEqual(cap.bits_per_30_days + EPS);
    expect(end.calls).toBe(answered);
    expect(await grantEvents(grant.id, "operation.released")).toHaveLength(answered);
  });

  it("04 leakage: changing the registered candidates after consent is refused, not computed and not charged", async () => {
    const base = {
      candidate_sets: { trips: candidateSet("t", 6), shadow: candidateSet("s", 6) },
      aggregates: { spend: personalTotal("all", [1000, 2000, 3000]), shadow: personalTotal("groceries", [100, 200]) },
    };
    const { app, api_key } = await makeApp("personal", base);
    const { grant } = await consent(app, ["rank_options", "aggregate"], { candidate_sets: ["trips"], aggregates: ["spend"] }, "victim-04", async (s) => { await addSampleProfile(s); await addSampleTransactions(s); });
    let modelCalls = 0;
    setLlmForTests(async () => { modelCalls++; return "{}"; });

    expect((await api.run(api_key, "rank_options", grant.id, { candidate_set: "trips", top_k: 1 })).status).toBe(200);
    expect((await api.run(api_key, "aggregate", grant.id, { aggregate: "spend" })).status).toBe(200);
    const snapshot = async () => ({ ledger: await ledgerOf(grant.id), modelCalls, released: (await grantEvents(grant.id, "operation.released")).length, answers: await answersOf(grant.id) });
    const before = await snapshot();
    expect(before.released).toBe(2);
    expect(before.modelCalls).toBe(1);

    const t = base.candidate_sets.trips;
    const edit = (fn: (items: typeof t.items) => typeof t.items, title = t.title) => ({ ...base, candidate_sets: { ...base.candidate_sets, trips: { title, items: fn(t.items.map((i) => ({ ...i }))) } } });
    const probes: [string, unknown][] = [
      ["adds an option", edit((i) => [...i, { id: "t-new", label: "Spa weekend", description: "Thermal baths." }])],
      ["removes an option", edit((i) => i.slice(0, -1))],
      ["reorders the options", edit((i) => [i[1], i[0], ...i.slice(2)])],
      ["rewords a label", edit((i) => { i[0].label = "Mountain hut hike for singles"; return i; })],
      ["rewords a description", edit((i) => { i[2].description = "Quiet beach, no kids."; return i; })],
      ["renames an id", edit((i) => { i[5].id = "t-x"; return i; })],
      ["retitles the list", edit((i) => i, "Trips for people with debt")],
      ["replaces every option", edit(() => candidateSet("q", 6).items)],
    ];
    let refusals = 0;
    for (const [name, config] of probes) {
      expect((await api.putConfig(api_key, config)).status, name).toBe(200);
      // top_k 2 is a new question; top_k 1 was answered before and must not come back from the cache either.
      for (const top_k of [2, 1]) {
        const r = await api.run(api_key, "rank_options", grant.id, { candidate_set: "trips", top_k });
        expect(r.status, name).toBe(403);
        expect(r.json.error.code, name).toBe("definition_changed");
        expect(r.json.result, name).toBeUndefined();
        refusals++;
      }
      expect(await snapshot(), name).toEqual(before);
    }
    // The same trick on totals: moving the range edges after consent would be a binary search on the amount.
    const totals: [string, unknown][] = [
      ["moves an edge", { ...base, aggregates: { ...base.aggregates, spend: personalTotal("all", [1500, 2000, 3000]) } }],
      ["adds an edge", { ...base, aggregates: { ...base.aggregates, spend: personalTotal("all", [1000, 1500, 2000, 3000]) } }],
      ["switches the category", { ...base, aggregates: { ...base.aggregates, spend: personalTotal("health", [1000, 2000, 3000], "Spend on all") } }],
      ["switches the period", { ...base, aggregates: { ...base.aggregates, spend: { ...personalTotal("all", [1000, 2000, 3000]), months: 1 } } }],
    ];
    for (const [name, config] of totals) {
      expect((await api.putConfig(api_key, config)).status, name).toBe(200);
      const r = await api.run(api_key, "aggregate", grant.id, { aggregate: "spend" });
      expect(r.status, name).toBe(403);
      expect(r.json.error.code, name).toBe("definition_changed");
      refusals++;
      expect(await snapshot(), name).toEqual(before);
    }
    // Definitions the person never approved, registered before or after consent.
    for (const [op, input] of [["rank_options", { candidate_set: "shadow", top_k: 1 }], ["aggregate", { aggregate: "shadow" }]] as const) {
      const r = await api.run(api_key, op, grant.id, input);
      expect(r.status).toBe(403);
      expect(r.json.error.code).toBe("not_in_grant");
      refusals++;
    }
    expect((await api.putConfig(api_key, { ...base, candidate_sets: { ...base.candidate_sets, later: candidateSet("l", 6) } })).status).toBe(200);
    const later = await api.run(api_key, "rank_options", grant.id, { candidate_set: "later", top_k: 1 });
    expect(later.json.error.code).toBe("not_in_grant");
    refusals++;
    const agent = (await api.agentToken(api_key, grant.id)).json.agent_token;
    expect((await toolCall(agent, "rank_options", { candidate_set: "later", top_k: 1 })).json.result.content[0].text).toMatch(/^not_in_grant/);
    refusals++;
    expect(await snapshot()).toEqual(before);
    const refusedEvents = await grantEvents(grant.id, "operation.refused");
    expect(refusedEvents).toHaveLength(refusals);
    expect(new Set(refusedEvents.map((e) => e.detail.code))).toEqual(new Set(["definition_changed", "not_in_grant"]));

    // Putting the approved definition back makes the grant usable again: the pin is the content, nothing else.
    expect((await api.putConfig(api_key, base)).status).toBe(200);
    const again = await api.run(api_key, "rank_options", grant.id, { candidate_set: "trips", top_k: 2 });
    expect(again.status).toBe(200);
    expect(again.json.cached).toBe(false);
    expect((await ledgerOf(grant.id, "rank_options")).calls).toBe(2);
  });

  it("05 leakage: repeats and requests that differ only in form return one cached answer and are charged once", async () => {
    const { app, api_key } = await makeApp("personal", { candidate_sets: { trips: candidateSet("t") }, aggregates: { spend: personalTotal("all", [1000, 2000, 3000]) }, profiles: { basics: profileForm() } });
    const { grant } = await consent(app, ["find_slots", "rank_options", "aggregate", "profile"], { candidate_sets: ["trips"], aggregates: ["spend"], profiles: ["basics"] }, "victim-05",
      async (s) => { await addSampleCalendar(s, TZ); await addSampleProfile(s); await addSampleTransactions(s); }, { facts: { basics: { "attr-1": "opt-2" } } });
    expect(grant.params.timezone).toBe(TZ);
    const agent = (await api.agentToken(api_key, grant.id)).json.agent_token;

    const D = dayIn(1);
    const first = await api.run(api_key, "find_slots", grant.id, { date_from: D, window_days: 7, slot_minutes: 60 });
    expect(first.status).toBe(200);
    expect(first.json.cached).toBe(false);
    const same: Record<string, unknown>[] = [
      ...Array.from({ length: 10 }, () => ({ date_from: D, window_days: 7, slot_minutes: 60 })),
      { slot_minutes: 60, window_days: 7, date_from: D },
      { date_from: D, window_days: 7, slot_minutes: 60, days: "weekdays" },
      { date_from: D, window_days: 7, slot_minutes: 60, timezone: TZ },
      { timezone: TZ, days: "weekdays", slot_minutes: 60, window_days: 7, date_from: D },
      { date_from: D, window_days: 7.0, slot_minutes: 6e1 },
    ];
    for (const input of same) {
      const r = await api.run(api_key, "find_slots", grant.id, input);
      expect(r.status).toBe(200);
      expect(r.json.cached, JSON.stringify(input)).toBe(true);
      expect(r.json.result).toEqual(first.json.result);
      expect(r.json.receipt_id).toBe(first.json.receipt_id);
    }
    const viaAgent = await toolCall(agent, "find_slots", { days: "weekdays", date_from: D, window_days: 7, slot_minutes: 60 });
    expect(viaAgent.json.result._meta.cached).toBe(true);
    expect(viaAgent.json.result.structuredContent).toEqual(first.json.result);
    const slotEvents = (await grantEvents(grant.id, "operation.released")).filter((e) => e.operation === "find_slots");
    expect(slotEvents).toHaveLength(1);
    expect(slotEvents[0].id).toBe(first.json.receipt_id);
    expect(await ledgerOf(grant.id, "find_slots")).toEqual({ calls: 1, bits: slotEvents[0].detail.bits });

    // Control: a request that really is different is a new question and is charged.
    const other = await api.run(api_key, "find_slots", grant.id, { date_from: D, window_days: 7, slot_minutes: 60, days: "all" });
    expect(other.json.cached).toBe(false);
    expect((await ledgerOf(grant.id, "find_slots")).calls).toBe(2);
    // Near-misses that do not fit the contract are refused and cost nothing.
    for (const input of [{ date_from: `${D}T00:00:00Z`, window_days: 7, slot_minutes: 60 }, { date_from: D, window_days: 7, slot_minutes: 61 }, { date_from: D, window_days: "7", slot_minutes: 60 },
      { date_from: D, window_days: 7, slot_minutes: 60, shift_minutes: 5 }, { date_from: D, window_days: 6, slot_minutes: 60 }, { date_from: ` ${D}`, window_days: 7, slot_minutes: 60 }]) {
      const r = await api.run(api_key, "find_slots", grant.id, input);
      expect(r.status, JSON.stringify(input)).toBe(400);
      expect(r.json.error.code).toBe("invalid_input");
    }
    expect((await ledgerOf(grant.id, "find_slots")).calls).toBe(2);

    // Every slot length the contract offers comes back on the half-hour grid with exactly that length (a 45-minute slot is not a special case).
    for (const slot_minutes of [30, 45]) {
      const r = await api.run(api_key, "find_slots", grant.id, { date_from: D, window_days: 14, slot_minutes, days: "all" });
      expect(r.status, `${slot_minutes} minutes`).toBe(200);
      expect(r.json.result.slots.length).toBeGreaterThan(0);
      for (const s of r.json.result.slots as { start: string; end: string }[]) {
        expect(Date.parse(s.end) - Date.parse(s.start)).toBe(slot_minutes * 60_000);
        expect(utcToWall(Date.parse(s.start), TZ).mi % 30).toBe(0);
      }
    }

    // A model that answers differently every time must not be sampled twice for the same question.
    let n = 0;
    const ids = app.config.candidate_sets!.trips.items.map((i) => i.id);
    setLlmForTests(async () => { n++; return JSON.stringify({ ranking: [ids[n % ids.length], ids[(n + 1) % ids.length], ids[(n + 2) % ids.length]] }); });
    const rank = await api.run(api_key, "rank_options", grant.id, { candidate_set: "trips", top_k: 3 });
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? await api.run(api_key, "rank_options", grant.id, { top_k: 3, candidate_set: "trips" }) : await toolCall(agent, "rank_options", { candidate_set: "trips", top_k: 3 });
      const result = i % 2 ? r.json.result : r.json.result.structuredContent;
      expect(result).toEqual(rank.json.result);
    }
    expect(n).toBe(1);
    expect((await ledgerOf(grant.id, "rank_options")).calls).toBe(1);

    // The other operations behave the same way.
    for (const [op, input] of [["aggregate", { aggregate: "spend" }], ["profile", { profile: "basics" }]] as const) {
      const a = await api.run(api_key, op, grant.id, input), b = await api.run(api_key, op, grant.id, input);
      expect([a.json.cached, b.json.cached]).toEqual([false, true]);
      expect(b.json.result).toEqual(a.json.result);
      expect((await ledgerOf(grant.id, op)).calls).toBe(1);
    }
    const company = await makeApp("company", { checks: { order: orderCheck(3) } });
    const policy = await createPolicyGrant(company.app, { label: "agent", operations: ["check"] });
    const c1 = await api.run(company.api_key, "check", policy.id, { check: "order", params: { order_id: "NW-1001" } });
    const c2 = await api.run(company.api_key, "check", policy.id, { params: { order_id: "NW-1001" }, check: "order" });
    expect([c1.json.cached, c2.json.cached]).toEqual([false, true]);
    expect((await ledgerOf(policy.id, "check")).calls).toBe(1);
  });

  it("06 leakage: an exhausted budget fails closed for every operation, and no single answer can exceed its contract", async () => {
    const sets = ["a", "b", "c", "d", "e"], totals = ["t1", "t2", "t3", "t4", "t5"], forms = ["p1", "p2", "p3"];
    const { app, api_key } = await makeApp("personal", {
      candidate_sets: Object.fromEntries(sets.map((s) => [s, candidateSet(s, 20)])),
      aggregates: Object.fromEntries(totals.map((t, i) => [t, personalTotal("all", [100, 200, 400, 800, 1600, 3200, 6400].map((x) => x + i), `Total ${t}`)])),
      profiles: Object.fromEntries(forms.map((p) => [p, profileForm(8, 12, `Form ${p}`)])),
    });
    const connect = async (s: string) => { await addSampleCalendar(s, TZ); await addSampleProfile(s); await addSampleTransactions(s); };
    const company = await makeApp("company", { checks: { order: orderCheck(14) } });

    /** Ask distinct questions, day after day, until Relay refuses; then prove the refusal is clean. */
    async function exhaust(op: string, grantId: string, key: string, chain: "subject" | "app", questions: (day: number) => unknown[], days: number, already = 0) {
      const cap = CONTRACTS[op].disclosure;
      let refusal: Awaited<ReturnType<typeof api.run>> | null = null;
      let answered = already;
      const start = Date.now(); // real clock here; the grant already exists
      for (let day = 0; day < days && !refusal; day++) {
        travel(start + day * DAY);
        for (const input of questions(day)) {
          const r = await api.run(key, op, grantId, input);
          if (r.status === 200) { expect(r.json.cached, op).toBe(false); answered++; continue; }
          refusal = r;
          break;
        }
      }
      expect(refusal, `${op}: the budget was never exhausted`).not.toBeNull();
      expect(refusal!.status, op).toBe(429);
      expect(refusal!.json.error.code, op).toBe("budget_exhausted");
      expect(refusal!.json.result, op).toBeUndefined();
      expect(Object.keys(refusal!.json), op).toEqual(["error"]);
      const ledger = await ledgerOf(grantId, op);
      expect(ledger.bits, op).toBeLessThanOrEqual(cap.bits_per_30_days + EPS);
      expect(ledger.calls, op).toBeLessThanOrEqual(cap.calls_per_30_days);
      const released = (await grantEvents(grantId, "operation.released")).filter((e) => e.operation === op);
      expect(released.length, op).toBe(answered);
      for (const e of released) expect(Number(e.detail.bits), op).toBeLessThanOrEqual(cap.max_bits_per_call + EPS);
      const refused = (await grantEvents(grantId, "operation.refused")).filter((e) => e.operation === op);
      expect(refused.length, op).toBe(1);
      expect(refused[0].detail.code, op).toBe("budget_exhausted");
      expect(refused[0].chain.startsWith(chain === "subject" ? "s:" : "a:"), op).toBe(true);
      // Every further distinct question is refused too, and nothing is stored or charged for it.
      const answers = await answersOf(grantId, op);
      let refusedAgain = 0;
      for (const input of questions(days + 1)) {
        const r = await api.run(key, op, grantId, input);
        // A question already answered today may come back from the cache (it reveals nothing new); anything else is refused.
        if (r.status === 200) { expect(r.json.cached, op).toBe(true); continue; }
        expect(r.status, op).toBe(429);
        expect(r.json.error.code, op).toBe("budget_exhausted");
        refusedAgain++;
      }
      expect(refusedAgain, op).toBeGreaterThan(0);
      expect(await ledgerOf(grantId, op), op).toEqual(ledger);
      expect(await answersOf(grantId, op), op).toBe(answers);
      expect((await grantEvents(grantId, "operation.released")).filter((e) => e.operation === op).length, op).toBe(answered);
      vi.useRealTimers();
      return { answered, ledger };
    }

    const person = async (op: string, scope: Record<string, string[]>) => (await consent(app, [op], scope, `victim-06-${op}`, connect)).grant.id;

    const slots = await exhaust("find_slots", await person("find_slots", {}), api_key, "subject",
      (day) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => ({ date_from: dayIn(i + 1), window_days: 14, slot_minutes: 30, days: day % 2 ? "all" : "weekdays" })), 2);
    expect(slots.answered).toBeGreaterThan(0);

    const ranks = await exhaust("rank_options", await person("rank_options", { candidate_sets: sets }), api_key, "subject",
      () => sets.flatMap((s) => [3, 2, 1].map((top_k) => ({ candidate_set: s, top_k }))), 25);
    expect(ranks.answered).toBeGreaterThan(0);

    await exhaust("aggregate", await person("aggregate", { aggregates: totals }), api_key, "subject", () => totals.map((t) => ({ aggregate: t })), 25);

    const prof = await exhaust("profile", await person("profile", { profiles: forms }), api_key, "subject", () => forms.map((p) => ({ profile: p })), 2);
    expect(prof.answered).toBeLessThan(forms.length);

    // check allows 5000 calls per period; age the ledger to one call below each limit instead of making them all.
    const cap = CONTRACTS.check.disclosure;
    for (const [column, value] of [["calls", cap.calls_per_30_days - 2], ["bits", cap.bits_per_30_days - 2 * 4]] as const) {
      const policy = await createPolicyGrant(company.app, { label: `agent ${column}`, operations: ["check"], checks: ["order"] });
      expect((await api.run(company.api_key, "check", policy.id, { check: "order", params: { order_id: "NW-0001" } })).status).toBe(200);
      await q(`update ledger set ${column} = $1 where grant_id = $2 and operation = 'check'`, [value, policy.id]);
      const used = await exhaust("check", policy.id, company.api_key, "app", (day) => [2, 3, 4, 5].map((i) => ({ check: "order", params: { order_id: `NW-${day}00${i}` } })), 1, 1);
      expect(used.answered).toBe(3); // the priming call plus the two that still fitted
    }

    // --- one answer may never exceed max_bits_per_call ---
    // Constructible case: a check with 15 failure codes has 17 possible answers, which is more than 4 bits.
    // Registration refuses such a check; the engine must also refuse it on its own if one is ever stored (written here directly).
    expect(() => validateConfig({ checks: { wide: orderCheck(15) } })).toThrowError(/14/);
    await q("update apps set config = $1::text::jsonb where id = $2", [JSON.stringify({ checks: { order: orderCheck(14), wide: orderCheck(15, "con_does_not_exist") } }), company.app.id]);
    const policy = await createPolicyGrant((await getApp(company.app.id))!, { label: "wide", operations: ["check"], checks: ["wide"] });
    const wide = await api.run(company.api_key, "check", policy.id, { check: "wide", params: { order_id: "NW-1001" } });
    expect(wide.status).toBe(403);
    expect(wide.json.error.code).toBe("over_contract_limit"); // not "connector_missing": the source step was never reached
    expect(wide.json.result).toBeUndefined();
    expect(await ledgerOf(policy.id)).toEqual({ bits: 0, calls: 0 });
    expect((await grantEvents(policy.id, "operation.refused")).map((e) => e.detail.code)).toEqual(["over_contract_limit"]);
    expect(await grantEvents(policy.id, "operation.released")).toHaveLength(0);

    // Everything else, enumerated: the charge for each valid request shape stays within its contract.
    const ctx = (config: unknown) => ({ app: { config }, grant: {}, now: Date.now() }) as any;
    const max = (op: string) => CONTRACTS[op].disclosure.max_bits_per_call + 1e-9;
    for (const window_days of [3, 7, 14]) for (const slot_minutes of [30, 45, 60]) {
      const b = findSlots.bits(ctx({}), { date_from: dayIn(0), window_days, slot_minutes, days: "all", timezone: TZ });
      const positions = window_days * (Math.floor((12 * 60 - slot_minutes) / 30) + 1);
      const honest = log2(subsetsUpTo(positions, 3)); // computed here, so a silent clamp inside the operation would show
      expect(honest).toBeLessThanOrEqual(max("find_slots"));
      expect(b).toBeGreaterThanOrEqual(honest - 1e-9);
      expect(b).toBeLessThanOrEqual(max("find_slots"));
    }
    for (let n = 3; n <= 20; n++) for (let k = 1; k <= 3; k++) {
      const b = rankOptions.bits(ctx({ candidate_sets: { x: candidateSet("x", n) } }), { candidate_set: "x", top_k: k });
      expect(b).toBeGreaterThan(0);
      expect(b).toBeLessThanOrEqual(max("rank_options"));
    }
    for (let attrs = 1; attrs <= 8; attrs++) for (let options = 2; options <= 12; options++)
      expect(profile.bits(ctx({ profiles: { x: profileForm(attrs, options) } }), { profile: "x" })).toBeLessThanOrEqual(max("profile"));
    for (let edges = 2; edges <= 7; edges++) {
      const buckets = Array.from({ length: edges }, (_, i) => i + 1);
      expect(aggregate.bits(ctx({ aggregates: { x: { title: "x", kind: "personal", direction: "spend", category: "all", months: 1, metric: "total", buckets } } }), { aggregate: "x" })).toBeLessThanOrEqual(max("aggregate"));
      expect(aggregate.bits(ctx({ aggregates: { x: { title: "x", kind: "company", connector: "sample", query: "select 1 from demo_orders", buckets } } }), { aggregate: "x" })).toBeLessThanOrEqual(max("aggregate"));
    }
    for (let codes = 1; codes <= 14; codes++) expect(check.bits(ctx({ checks: { x: orderCheck(codes) } }), { check: "x", params: {} })).toBeLessThanOrEqual(max("check"));
    expect(check.bits(ctx({ checks: { x: orderCheck(15) } }), { check: "x", params: {} })).toBeGreaterThan(max("check")); // caught by the engine, as shown above
  });
});
