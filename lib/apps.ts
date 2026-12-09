import { appChain, appendEvent, subjectChain } from "./audit";
import { type AppConfig, defHash, validateConfig } from "./config";
import { CONTRACTS, type Mode, getContract } from "./contracts";
import { type Sealed, hashPassword, hmac, newId, newSecret, open, seal, sha256, verifyPassword } from "./crypto";
import { isUniqueViolation, one, q } from "./db";
import { DAY_MS, signupCode } from "./env";
import { bad, denied, notFound, unauthorized } from "./errors";
import { lookupBits } from "./ops/lookup_bits";

export type Account = { id: string; email: string; name: string };
export type App = { id: string; account_id: string; name: string; mode: Mode; origins: string[]; key_prefix: string; config: AppConfig; created_at: number; /** The company switched field lookups on. Off by default. */ allow_fields: boolean };
export type Subject = { id: string; app_id: string; external_ref: string; created_at: number };
export type Pins = { candidate_sets?: Record<string, string>; aggregates?: Record<string, string>; profiles?: Record<string, string>; checks?: Record<string, string>; lookups?: Record<string, string>; facts?: Record<string, Record<string, string>>; timezone?: string; device?: string };
export type Grant = { id: string; app_id: string; subject_id: string | null; kind: "person" | "policy"; label: string; operations: string[]; params: Pins; expires_at: number; revoked_at: number | null; created_at: number };
export type LinkToken = { id: string; app_id: string; subject_id: string; operations: string[]; params: { candidate_sets?: string[]; aggregates?: string[]; profiles?: string[]; return_url?: string }; origin: string; expires_at: number; used_at: number | null; grant_id: string | null };
export type Connection = { id: string; owner: string; kind: string; label: string; meta: Record<string, any>; created_at: number };

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

// ---------- accounts ----------
export async function createAccount(email: string, password: string, name: string, code: string): Promise<Account> {
  const expected = signupCode();
  if (!expected || code !== expected) throw denied("bad_signup_code", "That sign-up code is not valid");
  email = email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw bad("invalid_email", "Enter a valid email address");
  if (password.length < 10) throw bad("weak_password", "Use a password of at least 10 characters");
  const id = newId("acct");
  try {
    await q("insert into accounts (id, email, pw_hash, name, created_at) values ($1,$2,$3,$4,$5)", [id, email, hashPassword(password), name.trim().slice(0, 80), Date.now()]);
  } catch (e) {
    if (isUniqueViolation(e)) throw bad("email_taken", "An account with this email already exists");
    throw e;
  }
  return { id, email, name };
}
export async function login(email: string, password: string): Promise<Account> {
  const row = await one<{ id: string; email: string; name: string; pw_hash: string }>("select * from accounts where email = $1", [email.trim().toLowerCase()]);
  if (!row || !verifyPassword(password, row.pw_hash)) throw unauthorized("Email or password is wrong");
  return { id: row.id, email: row.email, name: row.name };
}
export const getAccount = (id: string) => one<Account>("select id, email, name from accounts where id = $1", [id]);

// ---------- apps ----------
function normOrigins(origins: unknown): string[] {
  if (!Array.isArray(origins) || origins.length > 10) throw bad("invalid_origins", "origins must be a list of at most 10 web addresses");
  return origins.map((o) => {
    let u: URL;
    try { u = new URL(String(o)); } catch { throw bad("invalid_origins", `"${o}" is not a web address`); }
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) throw bad("invalid_origins", "origins must use https (http is allowed for localhost only)");
    return u.origin;
  });
}
export async function createApp(accountId: string, input: { name: string; mode: string; origins: unknown; id?: string; apiKey?: string }): Promise<{ app: App; api_key: string }> {
  const name = String(input.name ?? "").trim();
  if (!name || name.length > 60) throw bad("invalid_name", "Give the app a name of at most 60 characters");
  if (input.mode !== "personal" && input.mode !== "company") throw bad("invalid_mode", "mode is personal or company");
  const origins = normOrigins(input.origins ?? []);
  const id = input.id ?? newId("app");
  const api_key = input.apiKey ?? newSecret("rk");
  const created_at = Date.now();
  await q("insert into apps (id, account_id, name, mode, origins, key_hash, key_prefix, config, created_at) values ($1,$2,$3,$4,$5::text::jsonb,$6,$7,'{}'::jsonb,$8)",
    [id, accountId, name, input.mode, JSON.stringify(origins), sha256(api_key), api_key.slice(0, 10), created_at]);
  await appendEvent({ chain: appChain(id), type: "app.created", app_id: id, detail: { name, mode: input.mode } });
  return { app: { id, account_id: accountId, name, mode: input.mode, origins, key_prefix: api_key.slice(0, 10), config: {}, created_at, allow_fields: false }, api_key };
}
const APP_COLS = "id, account_id, name, mode, origins, key_prefix, config, created_at, allow_fields";
export const getApp = (id: string) => one<App>(`select ${APP_COLS} from apps where id = $1`, [id]);
export const listApps = (accountId: string) => q<App>(`select ${APP_COLS} from apps where account_id = $1 order by created_at desc`, [accountId]);
export async function appFromKey(key: string | null): Promise<App> {
  if (!key || !key.startsWith("rk_")) throw unauthorized("Send your API key as: Authorization: Bearer rk_...");
  const app = await one<App>(`select ${APP_COLS} from apps where key_hash = $1`, [sha256(key)]);
  if (!app) throw unauthorized("Unknown API key");
  return app;
}
export async function rotateKey(appId: string): Promise<string> {
  const key = newSecret("rk");
  await q("update apps set key_hash = $1, key_prefix = $2 where id = $3", [sha256(key), key.slice(0, 10), appId]);
  await appendEvent({ chain: appChain(appId), type: "app.key_rotated", app_id: appId });
  return key;
}
export async function setConfig(appId: string, config: unknown): Promise<AppConfig> {
  const clean = validateConfig(config);
  // One answer may never be wider than the lookup contract allows, so such a definition is refused here, before it can be saved.
  for (const [id, def] of Object.entries(clean.lookups ?? {}))
    if (lookupBits(def) > CONTRACTS.lookup.disclosure.max_bits_per_call) throw bad("invalid_config", `lookup ${id}: these fields could reveal ${lookupBits(def)} bits in one answer; the limit is ${CONTRACTS.lookup.disclosure.max_bits_per_call}. Use fewer fields or narrower ones.`);
  await q("update apps set config = $1::text::jsonb where id = $2", [JSON.stringify(clean), appId]);
  await appendEvent({ chain: appChain(appId), type: "app.config_changed", app_id: appId, detail: { sections: Object.keys(clean) } });
  return clean;
}
/**
 * A company's switch for field lookups. Only the console calls this: an API key cannot turn it on.
 * Turning it off stops every lookup at once, also for agents that were given one earlier.
 */
export async function setAllowFields(appId: string, on: boolean): Promise<boolean> {
  const rows = await q<{ mode: string }>("update apps set allow_fields = $1 where id = $2 and mode = 'company' and allow_fields <> $1 returning mode", [on, appId]);
  if (rows.length) await appendEvent({ chain: appChain(appId), type: "app.fields_switch", app_id: appId, detail: { on } });
  return on;
}
export async function setOrigins(appId: string, origins: unknown): Promise<string[]> {
  const o = normOrigins(origins);
  await q("update apps set origins = $1::text::jsonb where id = $2", [JSON.stringify(o), appId]);
  return o;
}

// ---------- subjects ----------
export async function getOrCreateSubject(appId: string, externalRef: string): Promise<Subject> {
  externalRef = String(externalRef ?? "").trim();
  if (!externalRef || externalRef.length > 120) throw bad("invalid_subject", "subject must be your own id for the person, at most 120 characters");
  const existing = await one<Subject>("select id, app_id, external_ref, created_at from subjects where app_id = $1 and external_ref = $2", [appId, externalRef]);
  if (existing) return existing;
  const id = newId("sub");
  try {
    await q("insert into subjects (id, app_id, external_ref, receipt_hash, created_at) values ($1,$2,$3,$4,$5)", [id, appId, externalRef, sha256(receiptToken(id)), Date.now()]);
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    return (await one<Subject>("select id, app_id, external_ref, created_at from subjects where app_id = $1 and external_ref = $2", [appId, externalRef]))!;
  }
  return { id, app_id: appId, external_ref: externalRef, created_at: Date.now() };
}
export const getSubject = (id: string) => one<Subject>("select id, app_id, external_ref, created_at from subjects where id = $1", [id]);
/** The person's private link to their receipts page. Derived, so it can be shown again without storing it. */
export const receiptToken = (subjectId: string) => `rr_${hmac("receipt", subjectId).slice(0, 43)}`;
export async function subjectFromReceipt(token: string): Promise<Subject | null> {
  if (!token.startsWith("rr_")) return null;
  return one<Subject>("select id, app_id, external_ref, created_at from subjects where receipt_hash = $1", [sha256(token)]);
}

// ---------- connections (encrypted source credentials or uploads) ----------
/** Used when library code connects a source outside a browser session (tests, scripts). Browser sessions always carry a real device id. */
export const NO_DEVICE = "none";
export const ownerOfSubject = (subjectId: string) => `sub:${subjectId}`;
export const ownerOfApp = (appId: string) => `app:${appId}`;
export async function addConnection(owner: string, kind: string, label: string, secret: string, meta: Record<string, unknown> = {}): Promise<Connection> {
  const id = newId("con");
  const enc = seal(secret, `${owner}|${id}`);
  const created_at = Date.now();
  await q("insert into connections (id, owner, kind, label, enc, meta, created_at) values ($1,$2,$3,$4,$5::text::jsonb,$6::text::jsonb,$7)", [id, owner, kind, label.slice(0, 80), JSON.stringify(enc), JSON.stringify(meta), created_at]);
  return { id, owner, kind, label, meta, created_at };
}
export const listConnections = (owner: string) => q<Connection>("select id, owner, kind, label, meta, created_at from connections where owner = $1 order by created_at asc", [owner]);
/** Decrypted sources of one kind. With `device`, only sources connected from that browser: a grant can never read sources connected elsewhere. */
export async function readConnections(owner: string, kindPrefix: string, device?: string): Promise<(Connection & { secret: string })[]> {
  const all = await q<Connection & { enc: Sealed }>("select * from connections where owner = $1 and kind like $2 order by created_at asc", [owner, `${kindPrefix}%`]);
  const rows = device === undefined ? all : all.filter((c) => c.meta?.device === device);
  return rows.map(({ enc, ...c }) => ({ ...c, secret: open(enc, `${owner}|${c.id}`) }));
}
export async function readConnection(owner: string, id: string): Promise<(Connection & { secret: string }) | null> {
  const row = await one<Connection & { enc: Sealed }>("select * from connections where owner = $1 and id = $2", [owner, id]);
  if (!row) return null;
  const { enc, ...c } = row;
  return { ...c, secret: open(enc, `${owner}|${c.id}`) };
}
/** Swap the stored secret of a live source for its successor, for providers that renew a token each time it is used. */
export const replaceSecret = (owner: string, id: string, secret: string) => q("update connections set enc = $1::text::jsonb where owner = $2 and id = $3", [JSON.stringify(seal(secret, `${owner}|${id}`)), owner, id]);
export const deleteConnection = (owner: string, id: string) => q("delete from connections where owner = $1 and id = $2 returning id", [owner, id]);

// ---------- link tokens (one consent session) ----------
const SECTION: Record<string, keyof AppConfig> = { rank_options: "candidate_sets", aggregate: "aggregates", profile: "profiles" };
export async function createLinkToken(app: App, input: { subject: string; operations: unknown; origin: string; candidate_sets?: unknown; aggregates?: unknown; profiles?: unknown; return_url?: unknown }, opts: { fromConsole?: boolean } = {}) {
  if (app.mode !== "personal") throw bad("wrong_mode", "Consent links are for personal-mode apps. Company-mode apps create policy grants in the console.");
  if (!Array.isArray(input.operations) || !input.operations.length) throw bad("invalid_operations", "operations must list at least one operation");
  const operations = [...new Set(input.operations.map(String))];
  for (const op of operations) {
    const c = getContract(op);
    if (!c || !c.modes.includes("personal")) throw bad("invalid_operations", `"${op}" is not an operation a person can approve`);
  }
  let origin: string;
  try { origin = new URL(String(input.origin)).origin; } catch { throw bad("invalid_origin", "origin must be the web address of the page that opens the widget"); }
  // The console's own test link is opened from Relay itself; every other link must come from a registered origin.
  if (!opts.fromConsole && !app.origins.includes(origin)) throw denied("origin_not_registered", `${origin} is not a registered origin for this app`);
  const params: LinkToken["params"] = {};
  for (const op of operations) {
    const section = SECTION[op];
    if (!section) continue;
    const ids = (input as any)[section];
    if (!Array.isArray(ids) || !ids.length || ids.length > 5) throw bad("missing_scope", `${op} needs "${section}": the ids (1 to 5) the person is asked to approve`);
    for (const id of ids) if (!(app.config[section] as any)?.[id]) throw bad("unknown_id", `${section} "${id}" is not registered for this app`);
    (params as any)[section] = ids.map(String);
  }
  // Where to send the person afterwards when the consent screen was opened as a full page (pop-ups blocked, in-app browsers).
  if (input.return_url !== undefined && input.return_url !== null) {
    let back: URL;
    try { back = new URL(String(input.return_url)); } catch { throw bad("invalid_return_url", "return_url must be a web address"); }
    if (back.origin !== origin || String(input.return_url).length > 500) throw bad("invalid_return_url", "return_url must be on the same origin as the page that opens the widget");
    back.hash = "";
    params.return_url = back.toString();
  }
  const subject = await getOrCreateSubject(app.id, input.subject);
  const token = newSecret("rl");
  const expires_at = Date.now() + 30 * 60_000;
  await q("insert into link_tokens (id, app_id, subject_id, operations, params, origin, expires_at, created_at) values ($1,$2,$3,$4::text::jsonb,$5::text::jsonb,$6,$7,$8)",
    [sha256(token), app.id, subject.id, JSON.stringify(operations), JSON.stringify(params), origin, expires_at, Date.now()]);
  return { link_token: token, expires_at: new Date(expires_at).toISOString(), subject_id: subject.id };
}
export async function getLinkToken(token: string): Promise<LinkToken> {
  const row = token.startsWith("rl_") ? await one<LinkToken>("select * from link_tokens where id = $1", [sha256(token)]) : null;
  if (!row) throw notFound("link_not_found", "This link is not valid");
  if (row.used_at) throw denied("link_used", "This link was already used. Go back to the app and start again.");
  if (row.expires_at < Date.now()) throw denied("link_expired", "This link has expired. Go back to the app and start again.");
  return row;
}

/** Pin the exact definitions the person saw, so the app cannot swap them after consent. */
function pinsFor(app: App, scope: Pick<LinkToken["params"], "candidate_sets" | "aggregates" | "profiles">): Pins {
  const pins: Pins = {};
  for (const section of ["candidate_sets", "aggregates", "profiles"] as const) {
    const ids = scope[section];
    if (!ids?.length) continue;
    pins[section] = Object.fromEntries(ids.map((id) => [id, defHash((app.config[section] as any)[id])]));
  }
  return pins;
}

export async function approveLink(token: string, opts: { days: number; facts?: Record<string, Record<string, string>>; timezone?: string; device?: string }): Promise<{ grant: Grant; receipt_token: string }> {
  const lt = await getLinkToken(token);
  const app = (await getApp(lt.app_id))!;
  const days = [1, 7, 30, 90].includes(opts.days) ? opts.days : 30;
  const pins = pinsFor(app, lt.params);
  if (opts.facts) pins.facts = opts.facts;
  if (opts.timezone) pins.timezone = opts.timezone;
  // The grant only ever reads sources that were connected from the same browser that approved it.
  pins.device = opts.device ?? NO_DEVICE;
  const claimed = await q("update link_tokens set used_at = $1 where id = $2 and used_at is null returning id", [Date.now(), lt.id]);
  if (!claimed.length) throw denied("link_used", "This link was already used");
  const grant = await insertGrant({ app_id: app.id, subject_id: lt.subject_id, kind: "person", label: "", operations: lt.operations, params: pins, days });
  await q("update link_tokens set grant_id = $1 where id = $2", [grant.id, lt.id]);
  await appendEvent({ chain: subjectChain(lt.subject_id), type: "grant.approved", app_id: app.id, grant_id: grant.id, detail: { operations: lt.operations, days, scope: lt.params } });
  return { grant, receipt_token: receiptToken(lt.subject_id) };
}

// ---------- grants ----------
async function insertGrant(g: { app_id: string; subject_id: string | null; kind: "person" | "policy"; label: string; operations: string[]; params: Pins; days: number }): Promise<Grant> {
  const id = newId("gr");
  const created_at = Date.now();
  const expires_at = created_at + g.days * DAY_MS;
  await q("insert into grants (id, app_id, subject_id, kind, label, operations, params, expires_at, created_at) values ($1,$2,$3,$4,$5,$6::text::jsonb,$7::text::jsonb,$8,$9)",
    [id, g.app_id, g.subject_id, g.kind, g.label, JSON.stringify(g.operations), JSON.stringify(g.params), expires_at, created_at]);
  return { id, app_id: g.app_id, subject_id: g.subject_id, kind: g.kind, label: g.label, operations: g.operations, params: g.params, expires_at, revoked_at: null, created_at };
}
/**
 * Company mode: the company, not a person, sets what an agent may run.
 * With `agent`, the grant belongs to a named agent of this company (see lib/agents.ts). Its disclosure budget and stored answers
 * are then counted against the agent, not against this one grant, so replacing or re-creating the grant never resets them.
 */
export async function createPolicyGrant(app: App, input: { label: string; operations: unknown; checks?: unknown; aggregates?: unknown; lookups?: unknown; days?: number }, agent?: { id: string }): Promise<Grant> {
  if (app.mode !== "company") throw bad("wrong_mode", "Policy grants are for company-mode apps");
  const operations = Array.isArray(input.operations) ? [...new Set(input.operations.map(String))] : [];
  if (!operations.length) throw bad("invalid_operations", "Choose at least one operation");
  for (const op of operations) if (!CONTRACTS[op]?.modes.includes("company")) throw bad("invalid_operations", `"${op}" is not available in company mode`);
  const pins: Pins = {};
  if (operations.includes("lookup") && app.allow_fields !== true) throw denied("fields_off", "Switch on field lookups in Settings first");
  for (const [op, section] of [["check", "checks"], ["aggregate", "aggregates"], ["lookup", "lookups"]] as const) {
    if (!operations.includes(op)) continue;
    const ids = Array.isArray((input as any)[section]) && (input as any)[section].length ? (input as any)[section].map(String) : Object.keys(app.config[section] ?? {});
    if (!ids.length) throw bad("missing_scope", `Register at least one entry under "${section}" first`);
    for (const id of ids) if (!(app.config[section] as any)?.[id]) throw bad("unknown_id", `${section} "${id}" is not registered`);
    pins[section] = Object.fromEntries(ids.map((id: string) => [id, defHash((app.config[section] as any)[id])]));
  }
  const days = Math.min(365, Math.max(1, Math.floor(input.days ?? 90)));
  const grant = await insertGrant({ app_id: app.id, subject_id: agent?.id ?? null, kind: "policy", label: String(input.label ?? "").slice(0, 60) || "Agent", operations, params: pins, days });
  await appendEvent({ chain: appChain(app.id), type: "grant.policy_created", app_id: app.id, grant_id: grant.id, detail: { operations, scope: pins, days, ...(agent ? { agent: agent.id, name: grant.label } : {}) } });
  return grant;
}
const GRANT_COLS = "id, app_id, subject_id, kind, label, operations, params, expires_at, revoked_at, created_at";
export const getGrant = (id: string) => one<Grant>(`select ${GRANT_COLS} from grants where id = $1`, [id]);
export const listGrants = (appId: string) => q<Grant>(`select ${GRANT_COLS} from grants where app_id = $1 order by created_at desc limit 200`, [appId]);
export const listSubjectGrants = (subjectId: string) => q<Grant>(`select ${GRANT_COLS} from grants where subject_id = $1 order by created_at desc`, [subjectId]);
/** What the disclosure budget is counted against: the person (per app) for personal grants, the agent for a company's agents, the grant itself for other company policies. */
export async function meterOf(g: Grant): Promise<{ id: string; created_at: number }> {
  const subject = g.subject_id ? await getSubject(g.subject_id) : null;
  return subject ? { id: `sub:${subject.id}`, created_at: subject.created_at } : { id: g.id, created_at: g.created_at };
}
/** A person's grants are logged in that person's chain. Everything a company allows, for every one of its agents, is logged in the company's one chain. */
export const chainOfGrant = (g: Pick<Grant, "subject_id" | "app_id" | "kind">) => (g.subject_id && g.kind !== "policy" ? subjectChain(g.subject_id) : appChain(g.app_id));
export async function revokeGrant(grant: Grant, by: "person" | "app" | "console"): Promise<void> {
  const rows = await q("update grants set revoked_at = $1, agent_hash = null where id = $2 and revoked_at is null returning id", [Date.now(), grant.id]);
  if (rows.length) await appendEvent({ chain: chainOfGrant(grant), type: "grant.revoked", app_id: grant.app_id, grant_id: grant.id, detail: { by } });
}
/** A bearer token an AI agent uses over MCP. It is bound to one grant and nothing else. */
export async function mintAgentToken(grant: Grant): Promise<string> {
  const token = newSecret("rg");
  await q("update grants set agent_hash = $1 where id = $2", [sha256(token), grant.id]);
  await appendEvent({ chain: chainOfGrant(grant), type: "grant.agent_token_issued", app_id: grant.app_id, grant_id: grant.id });
  return token;
}
export async function grantFromAgentToken(token: string | null): Promise<Grant> {
  if (!token || !token.startsWith("rg_")) throw unauthorized("Send the agent token as: Authorization: Bearer rg_...");
  const g = await one<Grant>(`select ${GRANT_COLS} from grants where agent_hash = $1`, [sha256(token)]);
  if (!g) throw unauthorized("Unknown or revoked agent token");
  return g;
}
