import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as agentPOST } from "@/app/api/mcp/[agent]/route";
import { MAX_AGENTS, addAgent, agentBudget, getAgent, issueAgentToken, listAgents, removeAgent, setAgentQuestions } from "@/lib/agents";
import { type App, addConnection, getApp, ownerOfApp, setConfig } from "@/lib/apps";
import { listAppEvents } from "@/lib/audit";
import type { AppConfig } from "@/lib/config";
import { CONTRACTS } from "@/lib/contracts";
import { q } from "@/lib/db";
import { ensureDemo } from "@/lib/demo";
import { fresh, makeApp } from "../helpers";
import { type Res, api, call, consentOverHttp, count, orderCheck, toolCall } from "./util";

/** One company, its tools and several agents. These tests try to get one agent past what the company ticked for it. */

const ORIGIN = "https://app.example";
type Check = NonNullable<AppConfig["checks"]>[string];
const check = (title: string, codes = 2): Check => ({ ...orderCheck(codes), title });
const total = (title: string): NonNullable<AppConfig["aggregates"]>[string] => ({ title, kind: "company", connector: "sample", query: "select count(*)::int as n from demo_customers where churn_risk = 'high'", buckets: [25, 50, 100], min_group: 10 });

/** An MCP message sent to one agent's own address. */
const at = (agentId: string, token: string | null, method: string, params?: unknown): Promise<Res> =>
  call(agentPOST, { path: `/api/mcp/${encodeURIComponent(agentId)}`, key: token, body: { jsonrpc: "2.0", id: 1, method, params }, params: { agent: agentId } });
const ask = (agentId: string, token: string, name: string, args: unknown) => at(agentId, token, "tools/call", { name, arguments: args });
const order = (check: string, n: number) => ({ check, params: { order_id: `NW-${1000 + n}` } });
const reload = async (app: App) => (await getApp(app.id))!;
const refusedWith = (r: Res, code: string) => {
  expect(r.status).toBe(200);
  expect(r.json.result.isError, r.text).toBe(true);
  expect(r.json.result.content[0].text).toMatch(new RegExp(`^${code}:`));
  expect(r.json.result.structuredContent).toBeUndefined();
};
const answered = (r: Res) => {
  expect(r.status).toBe(200);
  expect(r.json.result.isError, r.text).toBe(false);
  expect(Object.keys(r.json.result.structuredContent).sort()).toEqual(["answer", "reason"]);
  return r.json.result._meta.budget as { bits_left: number; calls_left: number };
};
const unknownToken = (r: Res) => {
  expect(r.status).toBe(401);
  expect(r.json.error.code).toBe(-32001);
  expect(r.json.result).toBeUndefined();
};

describe("a company's agents", () => {
  beforeAll(async () => { await fresh(); await ensureDemo(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("17 hub: an agent can ask only the questions the company ticked for it, at its own address or the shared one", async () => {
    const hub = await makeApp("company", { checks: { refundable: check("Refundable?"), cancellable: check("Cancellable?", 1), vip: check("VIP?", 3) }, aggregates: { risky: total("At risk") } });
    const support = (await addAgent(hub.app, { name: "Support agent", checks: ["refundable", "cancellable"] })).agent;
    const sales = (await addAgent(hub.app, { name: "Sales agent", checks: ["vip"], aggregates: ["risky"] })).agent;
    const supportToken = (await issueAgentToken(hub.app, support.id)).agent_token;
    const salesToken = (await issueAgentToken(hub.app, sales.id)).agent_token;
    expect(support.address).toBe(`http://localhost:3210/api/mcp/${support.id}`);
    expect(support.address).not.toBe(sales.address);

    // --- nothing is granted by default, and nothing that is not registered ---
    await expect(addAgent(hub.app, { name: "Empty agent" })).rejects.toMatchObject({ code: "no_questions" });
    await expect(addAgent(hub.app, { name: "Empty agent", checks: [], aggregates: [] })).rejects.toMatchObject({ code: "no_questions" });
    await expect(addAgent(hub.app, { name: "Guessing agent", checks: ["refundable", "not-registered"] })).rejects.toMatchObject({ code: "unknown_id" });
    expect((await listAgents(hub.app)).map((a) => a.name).sort()).toEqual(["Sales agent", "Support agent"]);

    // --- what each agent is shown is what it was given ---
    const tools = (await at(support.id, supportToken, "tools/list")).json.result.tools as { name: string; description: string }[];
    expect(tools.map((t) => t.name)).toEqual(["check"]);
    expect(tools[0].description).toContain('check "refundable"');
    expect(tools[0].description).toContain('check "cancellable"');
    expect(tools[0].description).not.toContain("vip");
    expect(tools[0].description).not.toContain("risky");
    expect(((await at(sales.id, salesToken, "tools/list")).json.result.tools as { name: string }[]).map((t) => t.name).sort()).toEqual(["aggregate", "check"]);

    // --- its own questions are answered; another agent's are refused before any data is read, and nothing is charged ---
    const before = answered(await ask(support.id, supportToken, "check", order("refundable", 1)));
    for (const send of [(args: unknown) => ask(support.id, supportToken, "check", args), (args: unknown) => toolCall(supportToken, "check", args)]) {
      refusedWith(await send(order("vip", 1)), "not_in_grant");
      refusedWith(await send({ check: "refundable", params: { order_id: "NW-1001" }, checks: ["vip"] }), "invalid_input");
      refusedWith(await send({ check: "refundable", params: { order_id: "NW-1001' or '1'='1" } }), "invalid_params");
      refusedWith(await send({ check: "refundable,vip", params: { order_id: "NW-1001" } }), "invalid_input");
      refusedWith(await send({ check: "never-registered", params: { order_id: "NW-1001" } }), "unknown_check");
      const other = await (send === toolCall ? toolCall(supportToken, "aggregate", { aggregate: "risky" }) : ask(support.id, supportToken, "aggregate", { aggregate: "risky" }));
      expect(other.json.error.code).toBe(-32602); // the tool does not exist for this agent
      expect(other.json.result).toBeUndefined();
    }
    expect((await agentBudget(support)).check.calls_left).toBe(before.calls_left);
    expect((await agentBudget(support)).aggregate.calls_left).toBe(CONTRACTS.aggregate.disclosure.calls_per_30_days);
    const refusals = (await listAppEvents(hub.app.id)).filter((e) => e.type === "operation.refused" && e.grant_id === support.grant!.id);
    expect(refusals.map((e) => e.detail.code)).toContain("not_in_grant");
    answered(await ask(sales.id, salesToken, "check", order("vip", 1)));

    // --- a token works only at its own agent's address ---
    for (const method of ["initialize", "tools/list", "ping"]) {
      unknownToken(await at(sales.id, supportToken, method));
      unknownToken(await at(support.id, salesToken, method));
    }
    unknownToken(await ask(sales.id, supportToken, "check", order("vip", 2)));
    unknownToken(await at("agt_does_not_exist", supportToken, "tools/list"));
    unknownToken(await at(support.grant!.id, supportToken, "tools/list"));

    // --- a question registered later is not the agent's until the company ticks it ---
    hub.app.config = await setConfig(hub.app.id, { ...hub.app.config, checks: { ...hub.app.config.checks, late: check("Late?") } });
    refusedWith(await ask(support.id, supportToken, "check", order("late", 1)), "not_in_grant");
    expect((await at(support.id, supportToken, "tools/list")).json.result.tools[0].description).not.toContain("late");

    // --- a question the company changes stops for the agent; its other questions go on ---
    hub.app.config = await setConfig(hub.app.id, { ...hub.app.config, checks: { ...hub.app.config.checks, cancellable: check("Cancellable?", 2) } });
    refusedWith(await ask(support.id, supportToken, "check", order("cancellable", 1)), "definition_changed");
    answered(await ask(support.id, supportToken, "check", order("refundable", 2)));
    expect((await getAgent(await reload(hub.app), support.id)).stale).toEqual(["cancellable"]);

    // --- unticking a question takes effect at once, with the same token and address ---
    const narrowed = await setAgentQuestions(await reload(hub.app), support.id, { checks: ["refundable"] });
    expect(narrowed.agent.id).toBe(support.id);
    expect(narrowed.grant.id).not.toBe(support.grant!.id);
    refusedWith(await ask(support.id, supportToken, "check", order("cancellable", 2)), "not_in_grant");
    answered(await ask(support.id, supportToken, "check", order("refundable", 3)));
    expect((await api.run(hub.api_key, "check", support.grant!.id, order("refundable", 4))).json.error.code).toBe("grant_revoked");

    // --- a removed agent's token is dead everywhere ---
    await removeAgent(await reload(hub.app), support.id);
    unknownToken(await ask(support.id, supportToken, "check", order("refundable", 5)));
    unknownToken(await toolCall(supportToken, "check", order("refundable", 5)));
    answered(await ask(sales.id, salesToken, "check", order("vip", 3)));
  });

  it("18 hub: an agent, its token and its address reach only its own company", async () => {
    const a = await makeApp("company", { checks: { order: check("Order A") } });
    const b = await makeApp("company", { checks: { order: check("Order B"), "secret-b": check("Secret of B") } });
    const agentA = (await addAgent(a.app, { name: "Helper", checks: ["order"] })).agent;
    const agentB = (await addAgent(b.app, { name: "Helper", checks: ["order", "secret-b"] })).agent;
    const tokenA = (await issueAgentToken(a.app, agentA.id)).agent_token;
    const tokenB = (await issueAgentToken(b.app, agentB.id)).agent_token;
    expect(agentA.id).not.toBe(agentB.id); // the same name in two companies is two agents

    // --- A's token at B's address, and B's questions under A's token ---
    for (const method of ["initialize", "tools/list", "ping"]) unknownToken(await at(agentB.id, tokenA, method));
    unknownToken(await ask(agentB.id, tokenA, "check", order("secret-b", 1)));
    refusedWith(await ask(agentA.id, tokenA, "check", order("secret-b", 1)), "unknown_check");
    refusedWith(await toolCall(tokenA, "check", order("secret-b", 1)), "unknown_check");
    expect((await at(agentA.id, tokenA, "tools/list")).text).not.toContain("secret-b");
    expect((await at(agentA.id, tokenA, "tools/list")).text).not.toContain("Secret of B");

    // --- A's API key with B's agent or grant ---
    expect((await api.run(a.api_key, "check", agentB.grant!.id, order("secret-b", 1))).json.error.code).toBe("grant_not_found");
    expect((await api.agentToken(a.api_key, agentB.grant!.id)).status).toBe(404);
    expect((await api.grant(a.api_key, agentB.grant!.id)).status).toBe(404);
    for (const attempt of [() => getAgent(a.app, agentB.id), () => setAgentQuestions(a.app, agentB.id, { checks: ["order"] }), () => issueAgentToken(a.app, agentB.id), () => removeAgent(a.app, agentB.id)])
      await expect(attempt()).rejects.toMatchObject({ code: "agent_not_found" });
    expect((await getAgent(b.app, agentB.id)).status).toBe("active");
    answered(await ask(agentB.id, tokenB, "check", order("secret-b", 1))); // B's own token still works: nothing above retired it

    // --- A registers a check that names a tool B connected: it is never read ---
    const fetched = vi.fn(async () => { throw new Error("no network call may happen in this test"); });
    vi.stubGlobal("fetch", fetched);
    const toolOfB = await addConnection(ownerOfApp(b.app.id), "company_rest", "B's order API", JSON.stringify({ type: "rest", base_url: "https://api.b.example" }), { type: "rest" });
    a.app.config = await setConfig(a.app.id, { checks: { ...a.app.config.checks, borrowed: { title: "Borrowed", connector: toolOfB.id, path: "/orders/{order_id}", params: { order_id: { pattern: "NW-[0-9]{4}" } }, conditions: [{ field: "status", op: "eq", value: "delivered", fail: "not_delivered" }] } } });
    await setAgentQuestions(a.app, agentA.id, { checks: ["order", "borrowed"] });
    refusedWith(await ask(agentA.id, tokenA, "check", order("borrowed", 1)), "connector_missing");
    expect(fetched).not.toHaveBeenCalled();
    vi.unstubAllGlobals();

    // --- budgets and logs are per company ---
    answered(await ask(agentA.id, tokenA, "check", order("order", 1)));
    const left = { a: (await agentBudget(agentA)).check.calls_left, b: (await agentBudget(agentB)).check.calls_left };
    answered(await ask(agentA.id, tokenA, "check", order("order", 2)));
    expect((await agentBudget(agentA)).check.calls_left).toBe(left.a - 1);
    expect((await agentBudget(agentB)).check.calls_left).toBe(left.b);
    const logA = await listAppEvents(a.app.id), logB = await listAppEvents(b.app.id);
    expect(logA.every((e) => e.chain === `a:${a.app.id}`)).toBe(true);
    expect(logB.every((e) => e.chain === `a:${b.app.id}`)).toBe(true);
    expect(JSON.stringify(logA)).not.toContain(agentB.id);
    expect(JSON.stringify(logB)).not.toContain(agentA.id);
    expect(JSON.stringify(logB)).not.toContain("borrowed");

    // --- agents exist only for companies; a person's token is not an agent's ---
    const personal = await makeApp("personal", {}, [ORIGIN]);
    await expect(addAgent(personal.app, { name: "Helper", checks: ["order"] })).rejects.toMatchObject({ code: "wrong_mode" });
    const person = await consentOverHttp(personal.api_key, { subject: "hub-18", operations: ["find_slots"], origin: ORIGIN }, [{ kind: "calendar_sample" }]);
    const personToken = (await api.agentToken(personal.api_key, person.grantId)).json.agent_token as string;
    expect((await api.mcp(personToken, "tools/list")).status).toBe(200);
    unknownToken(await at(person.subjectId, personToken, "tools/list"));
    unknownToken(await at(agentA.id, personToken, "tools/list"));
  });

  it("19 hub: a new token, new questions or removing and adding an agent again never resets its budget, and new names are capped", async () => {
    const hub = await makeApp("company", { checks: { order: check("Order", 3), other: check("Other", 1) } });
    const cap = CONTRACTS.check.disclosure;
    const first = (await addAgent(hub.app, { name: "Reporter", checks: ["order"] })).agent;
    let token = (await issueAgentToken(hub.app, first.id)).agent_token;
    const left = async (n: number) => answered(await ask(first.id, token, "check", order("order", n))).calls_left;

    expect(await left(1)).toBe(cap.calls_per_30_days - 1);
    expect(await left(2)).toBe(cap.calls_per_30_days - 2);

    // --- a new token ---
    const oldToken = token;
    token = (await issueAgentToken(hub.app, first.id)).agent_token;
    unknownToken(await ask(first.id, oldToken, "check", order("order", 3)));
    expect(await left(3)).toBe(cap.calls_per_30_days - 3);

    // --- new questions: a new grant, the same budget, the same stored answers ---
    const changed = await setAgentQuestions(hub.app, first.id, { checks: ["order", "other"] });
    expect(changed.grant.id).not.toBe(first.grant!.id);
    const repeat = await ask(first.id, token, "check", order("order", 3));
    expect(repeat.json.result._meta.cached).toBe(true);
    expect(await left(4)).toBe(cap.calls_per_30_days - 4);

    // --- removed, then added again under the same name, however it is spelled ---
    await removeAgent(hub.app, first.id);
    await expect(addAgent(hub.app, { name: "!!!", checks: ["order"] })).rejects.toMatchObject({ code: "invalid_name" });
    const again = (await addAgent(hub.app, { name: "  REPORTER ", checks: ["order"] })).agent;
    expect(again.id).toBe(first.id);
    expect(again.address).toBe(first.address);
    await expect(addAgent(hub.app, { name: "reporter", checks: ["order"] })).rejects.toMatchObject({ code: "agent_exists" });
    unknownToken(await ask(first.id, token, "check", order("order", 5)));
    token = (await issueAgentToken(hub.app, first.id)).agent_token;
    expect(await left(5)).toBe(cap.calls_per_30_days - 5);

    // --- the budget is one row, kept under the agent and never under one of its grants ---
    const grantIds = (await q<{ id: string }>("select id from grants where subject_id = $1", [first.id])).map((g) => g.id);
    expect(grantIds.length).toBe(3);
    expect(await count("ledger", "grant_id = $1 and operation = 'check'", [`sub:${first.id}`])).toBe(1);
    for (const id of grantIds) expect(await count("ledger", "grant_id = $1", [id])).toBe(0);

    // --- once it is used up, none of the three ways brings it back ---
    await q("update ledger set calls = $1 where grant_id = $2 and operation = 'check'", [cap.calls_per_30_days, `sub:${first.id}`]);
    refusedWith(await ask(first.id, token, "check", order("order", 6)), "budget_exhausted");
    token = (await issueAgentToken(hub.app, first.id)).agent_token;
    refusedWith(await ask(first.id, token, "check", order("order", 6)), "budget_exhausted");
    const renewed = await setAgentQuestions(hub.app, first.id, { checks: ["order", "other"] });
    refusedWith(await ask(first.id, token, "check", order("order", 6)), "budget_exhausted");
    refusedWith(await ask(first.id, token, "check", order("other", 6)), "budget_exhausted");
    const overRest = await api.run(hub.api_key, "check", renewed.grant.id, order("order", 6));
    expect(overRest.status).toBe(429);
    expect(overRest.json.error.code).toBe("budget_exhausted");
    await removeAgent(hub.app, first.id);
    const back = (await addAgent(hub.app, { name: "Reporter", checks: ["order"] })).agent;
    token = (await issueAgentToken(hub.app, back.id)).agent_token;
    refusedWith(await ask(back.id, token, "check", order("order", 6)), "budget_exhausted");
    expect((await ask(back.id, token, "check", order("order", 3))).json.result._meta.cached).toBe(true); // what it already learned costs nothing

    // --- a new name is a new budget, so the number of names is capped, and removing one does not free its place ---
    for (let i = 2; i <= MAX_AGENTS; i++) await addAgent(hub.app, { name: `Agent ${i}`, checks: ["order"] });
    expect((await listAgents(hub.app)).filter((x) => x.status === "active").length).toBe(MAX_AGENTS);
    await expect(addAgent(hub.app, { name: "One too many", checks: ["order"] })).rejects.toMatchObject({ code: "agent_limit" });
    const second = (await listAgents(hub.app)).find((x) => x.name === "Agent 2")!;
    await removeAgent(hub.app, second.id);
    await expect(addAgent(hub.app, { name: "One too many", checks: ["order"] })).rejects.toMatchObject({ code: "agent_limit" });
    expect((await listAgents(hub.app)).some((x) => x.slug === "one-too-many")).toBe(false);
    expect((await addAgent(hub.app, { name: "agent 2", checks: ["order"] })).agent.id).toBe(second.id); // the removed one may come back as itself

    // --- only when a removed agent's last budget period is over does its place open ---
    await removeAgent(hub.app, second.id);
    await q("update grants set revoked_at = $1 where subject_id = $2", [Date.now() - 31 * 86_400_000, second.id]);
    expect((await addAgent(hub.app, { name: "One too many", checks: ["order"] })).agent.status).toBe("active");
  });
});
