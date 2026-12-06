import { type App, type Grant, createPolicyGrant, mintAgentToken, revokeGrant } from "./apps";
import { defHash } from "./config";
import { CONTRACTS } from "./contracts";
import { newId } from "./crypto";
import { isUniqueViolation, one, q } from "./db";
import { DAY_MS, appUrl } from "./env";
import { bad, denied, notFound } from "./errors";
import { remaining } from "./ledger";

/**
 * A company's AI agents.
 *
 * An agent is a standing identity inside one company app: a name, the registered questions it may ask, its own address and token.
 * What it may ask is held in a policy grant, which pins each question by hash. Changing the questions replaces the grant.
 *
 * The identity is what the disclosure budget and the stored answers are counted against. It is found again by the agent's name,
 * so changing an agent's questions, removing it and adding it again, or asking for a new token never starts a fresh budget.
 * Because a new name is a new identity, the number of identities a company can hold is capped, and a removed agent keeps its
 * place until its last budget period (30 days) has passed.
 */
export const MAX_AGENTS = 10;
const PERIOD = 30 * DAY_MS;
const AGENT_OPS = ["check", "aggregate", "lookup"] as const;

export type Budget = { bits_left: number; calls_left: number; resets_at: string };
export type Agent = {
  id: string; name: string; slug: string; created_at: number;
  status: "active" | "removed";
  /** The grant it asks under now, or its last one. */
  grant: Grant | null;
  checks: string[]; aggregates: string[];
  /** Field lists it may read from one record. Empty unless the company switched lookups on and ticked one. */
  lookups: string[];
  /** Questions that changed after this agent was given them. They are refused until its questions are saved again. */
  stale: string[];
  has_token: boolean; address: string; ended_at: number | null;
};

/** One spelling per agent: "Support Agent", "support-agent" and " SUPPORT  AGENT " are the same agent. */
export function agentSlug(name: string): string {
  return String(name ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}
export const agentAddress = (agentId: string) => `${appUrl()}/api/mcp/${agentId}`;
const refOf = (slug: string) => `agent:${slug}`;
const meterOfAgent = (a: { id: string; created_at: number }) => ({ id: `sub:${a.id}`, created_at: a.created_at });

type Row = { id: string; external_ref: string; created_at: number };
type GrantRow = Grant & { has_token: boolean };
const GRANTS = "select id, app_id, subject_id, kind, label, operations, params, expires_at, revoked_at, created_at, (agent_hash is not null) as has_token from grants";

function view(row: Row, grants: GrantRow[], app: App, now: number): Agent {
  const mine = grants.filter((g) => g.subject_id === row.id).sort((a, b) => b.created_at - a.created_at);
  const live = mine.find((g) => !g.revoked_at && g.expires_at > now);
  const latest = live ?? mine[0] ?? null;
  const checks = Object.keys(latest?.params.checks ?? {}), aggregates = Object.keys(latest?.params.aggregates ?? {}), lookups = Object.keys(latest?.params.lookups ?? {});
  const stale = [
    ...checks.filter((id) => !app.config.checks?.[id] || defHash(app.config.checks[id]) !== latest!.params.checks![id]),
    ...aggregates.filter((id) => !app.config.aggregates?.[id] || defHash(app.config.aggregates[id]) !== latest!.params.aggregates![id]),
    ...lookups.filter((id) => !app.config.lookups?.[id] || defHash(app.config.lookups[id]) !== latest!.params.lookups![id]),
  ];
  const slug = row.external_ref.slice("agent:".length);
  const { has_token, ...grant } = latest ?? ({ has_token: false } as GrantRow);
  return {
    id: row.id, slug, name: latest?.label || slug, created_at: row.created_at, status: live ? "active" : "removed",
    grant: latest ? (grant as Grant) : null, checks, aggregates, lookups, stale, has_token: !!live && has_token, address: agentAddress(row.id),
    ended_at: live ? null : mine.reduce<number | null>((m, g) => Math.max(m ?? 0, g.revoked_at ?? g.expires_at), null),
  };
}

export async function listAgents(app: App): Promise<Agent[]> {
  const rows = await q<Row>("select id, external_ref, created_at from subjects where app_id = $1 and external_ref like 'agent:%' order by created_at asc", [app.id]);
  if (!rows.length) return [];
  const grants = await q<GrantRow>(`${GRANTS} where app_id = $1 and kind = 'policy' and subject_id is not null`, [app.id]);
  const now = Date.now();
  return rows.map((r) => view(r, grants, app, now));
}
/** The agent, only if it belongs to this company. Otherwise it does not exist as far as the caller can tell. */
export async function getAgent(app: App, agentId: string): Promise<Agent> {
  const agent = (await listAgents(app)).find((a) => a.id === agentId);
  if (!agent) throw notFound("agent_not_found", "No such agent for this company");
  return agent;
}

/** What is left of each of the agent's 30-day limits. Counted against the agent, so it is the same before and after any change to it. */
export async function agentBudget(agent: Pick<Agent, "id" | "created_at">): Promise<Record<string, Budget>> {
  const out: Record<string, Budget> = {};
  for (const op of AGENT_OPS) out[op] = await remaining(meterOfAgent(agent), CONTRACTS[op]);
  return out;
}

type Selection = { checks?: unknown; aggregates?: unknown; lookups?: unknown; days?: number };
const idList = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.map(String))] : []);

/**
 * The questions are named one by one. Nothing is granted by default: an agent with no question named gets no grant at all,
 * and a question that is not registered is refused before anything is stored.
 */
function chosen(app: App, sel: Selection): { checks: string[]; aggregates: string[]; lookups: string[] } {
  const checks = idList(sel.checks), aggregates = idList(sel.aggregates), lookups = idList(sel.lookups);
  if (!checks.length && !aggregates.length && !lookups.length) throw bad("no_questions", "Choose at least one question this agent may ask");
  for (const id of checks) if (!app.config.checks?.[id]) throw bad("unknown_id", `checks "${id}" is not registered`);
  for (const id of aggregates) {
    if (!app.config.aggregates?.[id]) throw bad("unknown_id", `aggregates "${id}" is not registered`);
    if (app.config.aggregates[id].kind !== "company") throw bad("unknown_id", `aggregates "${id}" is not a company total`);
  }
  // Field lists need the company's own switch. While it is off, none can be given to an agent.
  if (lookups.length && app.allow_fields !== true) throw denied("fields_off", "Switch on field lookups in Settings first");
  for (const id of lookups) if (!app.config.lookups?.[id]) throw bad("unknown_id", `lookups "${id}" is not registered`);
  return { checks, aggregates, lookups };
}
async function grantFor(app: App, agent: { id: string }, name: string, sel: Selection): Promise<Grant> {
  const { checks, aggregates, lookups } = chosen(app, sel);
  const operations = [...(checks.length ? ["check"] : []), ...(aggregates.length ? ["aggregate"] : []), ...(lookups.length ? ["lookup"] : [])];
  return createPolicyGrant(app, { label: name, operations, ...(checks.length ? { checks } : {}), ...(aggregates.length ? { aggregates } : {}), ...(lookups.length ? { lookups } : {}), days: sel.days ?? 90 }, { id: agent.id });
}

/** An identity counts while it is active, and for one budget period after it was removed. */
const holdsPlace = (a: Agent, now: number) => a.status === "active" || !a.grant || (a.ended_at ?? 0) > now - PERIOD;

/**
 * Add an agent, or bring back one that was removed. The name decides which agent it is: the same name is the same agent,
 * with the budget it had already used.
 */
export async function addAgent(app: App, input: { name: string } & Selection): Promise<{ agent: Agent; grant: Grant }> {
  if (app.mode !== "company") throw bad("wrong_mode", "Agents belong to company-mode apps");
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  const slug = agentSlug(name);
  if (!name || name.length > 60 || !slug) throw bad("invalid_name", "Give the agent a name of at most 60 characters, with at least one letter or digit");
  chosen(app, input); // refuse a bad choice before an identity is stored for it
  const now = Date.now();
  const agents = await listAgents(app);
  const existing = agents.find((a) => a.slug === slug);
  if (existing?.status === "active") throw bad("agent_exists", "An agent with this name already exists. Change its questions instead.");
  const others = agents.filter((a) => a.slug !== slug && holdsPlace(a, now)).length;
  if (others >= MAX_AGENTS) throw denied("agent_limit", `A company can have at most ${MAX_AGENTS} agents. An agent removed in the last 30 days still counts.`);
  let row: Row;
  if (existing) row = { id: existing.id, external_ref: refOf(slug), created_at: existing.created_at };
  else {
    row = { id: newId("agt"), external_ref: refOf(slug), created_at: now };
    try {
      // An agent has no receipts page, so its receipt column holds a value no receipt link can match.
      await q("insert into subjects (id, app_id, external_ref, receipt_hash, created_at) values ($1,$2,$3,$4,$5)", [row.id, app.id, row.external_ref, `none:${row.id}`, row.created_at]);
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      row = (await one<Row>("select id, external_ref, created_at from subjects where app_id = $1 and external_ref = $2", [app.id, refOf(slug)]))!;
    }
  }
  let grant: Grant;
  try { grant = await grantFor(app, row, name, input); } catch (e) {
    // An identity that never got a grant must not hold one of the company's places.
    if (!existing) await q("delete from subjects where id = $1 and not exists (select 1 from grants where subject_id = $1)", [row.id]);
    throw e;
  }
  return { agent: await getAgent(app, row.id), grant };
}

/**
 * Replace what an agent may ask. The new grant pins the questions as they are now; the old one ends at once.
 * The agent keeps its address, its token and its used budget.
 */
export async function setAgentQuestions(app: App, agentId: string, sel: Selection): Promise<{ agent: Agent; grant: Grant }> {
  const agent = await getAgent(app, agentId);
  if (agent.status !== "active" || !agent.grant) throw bad("agent_removed", "This agent was removed. Add it again under the same name.");
  const old = agent.grant;
  const daysLeft = Math.max(1, Math.ceil((old.expires_at - Date.now()) / DAY_MS));
  const grant = await grantFor(app, agent, agent.name, { ...sel, days: sel.days ?? daysLeft });
  const token = await one<{ agent_hash: string | null }>("select agent_hash from grants where id = $1", [old.id]);
  await revokeGrant(old, "console");
  if (token?.agent_hash) await q("update grants set agent_hash = $1 where id = $2 and revoked_at is null", [token.agent_hash, grant.id]);
  return { agent: await getAgent(app, agentId), grant };
}

/** Stop an agent. Its token stops with it. Its budget and its place in the log stay. */
export async function removeAgent(app: App, agentId: string): Promise<void> {
  const agent = await getAgent(app, agentId);
  const live = await q<GrantRow>(`${GRANTS} where app_id = $1 and subject_id = $2 and revoked_at is null`, [app.id, agent.id]);
  for (const { has_token: _t, ...g } of live) await revokeGrant(g as Grant, "console");
}

/** A new token for the agent's own address. The token it had before stops working. */
export async function issueAgentToken(app: App, agentId: string): Promise<{ agent: Agent; agent_token: string; mcp_url: string }> {
  const agent = await getAgent(app, agentId);
  if (agent.status !== "active" || !agent.grant) throw bad("agent_removed", "This agent is not active");
  return { agent, agent_token: await mintAgentToken(agent.grant), mcp_url: agent.address };
}

/** Who asked, for the log: every policy grant of this company with the name it ran under. */
export async function agentNames(appId: string): Promise<Map<string, { agent_id: string | null; name: string }>> {
  const rows = await q<{ id: string; subject_id: string | null; label: string }>("select id, subject_id, label from grants where app_id = $1 and kind = 'policy'", [appId]);
  return new Map(rows.map((r) => [r.id, { agent_id: r.subject_id, name: r.label }]));
}
