import { beforeAll, describe, expect, it } from "vitest";
import { getApp } from "@/lib/apps";
import { verifyChain } from "@/lib/audit";
import { DEMO, demoSupportGrant, ensureDemo } from "@/lib/demo";
import { runOperation } from "@/lib/engine";
import { addSampleCalendar } from "@/lib/sources/calendar";
import { addSampleProfile } from "@/lib/sources/documents";
import { addSampleTransactions } from "@/lib/sources/transactions";
import { consent, fresh, today } from "./helpers";

describe("the five operations, end to end", () => {
  beforeAll(async () => { await fresh(); await ensureDemo(); });

  it("find_slots returns up to three free slots and nothing else", async () => {
    const app = (await getApp(DEMO.booking))!;
    const { grant, subjectId } = await consent(app, ["find_slots"], {}, "u1", (s) => addSampleCalendar(s, "Europe/Berlin"));
    const r = await runOperation({ app, grantId: grant.id, operation: "find_slots", input: { date_from: today(), window_days: 7, slot_minutes: 60 }, channel: "api" });
    const out = r.result as { slots: { start: string; end: string }[] };
    expect(Object.keys(out)).toEqual(["slots"]);
    expect(out.slots.length).toBeGreaterThan(0);
    expect(out.slots.length).toBeLessThanOrEqual(3);
    for (const s of out.slots) expect(Object.keys(s).sort()).toEqual(["end", "start"]);
    expect((await verifyChain(`s:${subjectId}`)).ok).toBe(true);
  });

  it("rank_options returns registered ids only", async () => {
    const app = (await getApp(DEMO.trips))!;
    const { grant } = await consent(app, ["rank_options"], { candidate_sets: ["health-tariffs"] }, "u2", addSampleProfile);
    const r = await runOperation({ app, grantId: grant.id, operation: "rank_options", input: { candidate_set: "health-tariffs", top_k: 3 }, channel: "api" });
    const ranking = (r.result as { ranking: string[] }).ranking;
    expect(ranking).toHaveLength(3);
    const ids = app.config.candidate_sets!["health-tariffs"].items.map((i) => i.id);
    for (const id of ranking) expect(ids).toContain(id);
    expect(ranking).not.toContain("alternative-care");
  });

  it("aggregate returns a range, not an amount", async () => {
    const app = (await getApp(DEMO.coach))!;
    const { grant } = await consent(app, ["aggregate"], { aggregates: ["rent-paid", "income"] }, "u3", addSampleTransactions);
    const r = await runOperation({ app, grantId: grant.id, operation: "aggregate", input: { aggregate: "rent-paid" }, channel: "api" });
    expect(Object.keys(r.result as object).sort()).toEqual(["bucket", "from", "to"]);
    await expect(runOperation({ app, grantId: grant.id, operation: "aggregate", input: { aggregate: "income-year" }, channel: "api" })).rejects.toMatchObject({ code: "not_in_grant" });
  });

  it("profile releases only what the person approved", async () => {
    const app = (await getApp(DEMO.assistant))!;
    const { grant } = await consent(app, ["profile"], { profiles: ["loan-precheck"] }, "u4", addSampleProfile, { facts: { "loan-precheck": { employment: "permanent", residence: "germany", bogus: "x", "net-income": "not-an-option" } } });
    const r = await runOperation({ app, grantId: grant.id, operation: "profile", input: { profile: "loan-precheck" }, channel: "api" });
    expect(r.result).toEqual({ facts: { employment: "permanent", residence: "germany" } });
  });

  it("check answers yes or no with a reason code", async () => {
    const { app, grant } = await demoSupportGrant();
    const run = (order_id: string) => runOperation({ app, grantId: grant.id, operation: "check", input: { check: "order-refundable", params: { order_id } }, channel: "api" }).then((r) => r.result);
    expect(await run("NW-1001")).toEqual({ answer: true, reason: "ok" });
    expect(await run("NW-1002")).toEqual({ answer: false, reason: "outside_30_day_window" });
    expect(await run("NW-1003")).toEqual({ answer: false, reason: "final_sale_item" });
    expect(await run("NW-1004")).toEqual({ answer: false, reason: "not_delivered_yet" });
    expect(await run("NW-9999")).toEqual({ answer: false, reason: "not_found" });
    const agg = await runOperation({ app, grantId: grant.id, operation: "aggregate", input: { aggregate: "iceland-customers" }, channel: "api" });
    expect(agg.result).toEqual({ bucket: -1, from: null, to: null });
  });
});

describe("find_slots stays on the grid for every slot length", () => {
  it("returns valid slots for 30, 45 and 60 minutes on an empty calendar", async () => {
    const { addIcsUpload } = await import("@/lib/sources/calendar");
    const app = (await getApp(DEMO.booking))!;
    const { grant } = await consent(app, ["find_slots"], {}, "grid-user", (s) => addIcsUpload(s, "BEGIN:VCALENDAR\nEND:VCALENDAR", "Europe/Berlin"));
    for (const slot_minutes of [30, 45, 60]) for (const window_days of [3, 7, 14]) {
      const r = await runOperation({ app, grantId: grant.id, operation: "find_slots", input: { date_from: today(), window_days, slot_minutes, days: "all" }, channel: "api" }).catch((e) => e);
      if (r.code === "budget_exhausted") continue;
      const slots = (r.result as { slots: { start: string; end: string }[] }).slots;
      expect(slots.length).toBeGreaterThan(0);
      for (const s of slots) {
        expect(new Date(s.start).getUTCMinutes() % 30).toBe(0);
        expect(Date.parse(s.end) - Date.parse(s.start)).toBe(slot_minutes * 60000);
      }
    }
  });
});
