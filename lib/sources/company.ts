import { type App, ownerOfApp, readConnection } from "../apps";
import { assertSafeSelect } from "../config";
import { q } from "../db";
import { RelayError, bad } from "../errors";
import { assertPublicHostname, assertPublicHttps, assertResolvesPublic, fetchText } from "../net";
import { callJson, unavailable } from "./api";
import { type McpSecret, mcpProbe, mcpRecord } from "./mcp-client";
import { type PresetSecret, presetById, presetRecord, validatePresetSecret } from "./presets";
import { assertRestrictedKey, stripeRecord } from "./stripe";

export type CompanySecret =
  | { type: "postgres"; url: string }
  | { type: "rest"; base_url: string; header_name?: string; header_value?: string }
  | { type: "stripe"; key: string }
  | { type: "hubspot"; token: string }
  | McpSecret
  | PresetSecret;
const CONNECTOR_NAMES: Record<Exclude<CompanySecret["type"], "preset">, string> = { postgres: "Database", rest: "REST API", stripe: "Stripe", hubspot: "HubSpot", mcp: "MCP server" };
/** The name a connector gets when the company gives none, and the type shown next to it. */
export const connectorName = (secret: CompanySecret): string => (secret.type === "preset" ? presetById(secret.preset)?.name ?? "Tool" : CONNECTOR_NAMES[secret.type]);
export const connectorType = (secret: CompanySecret): string => (secret.type === "preset" ? secret.preset : secret.type);

/**
 * The one host a connection string points at. Lists of hosts and any parameter that could redirect the connection
 * (host, hostaddr, port, service, options) are refused; only sslmode may be given.
 */
export function postgresHost(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { throw bad("invalid_connector", "That connection string is not valid"); }
  for (const key of u.searchParams.keys()) if (key !== "sslmode") throw bad("invalid_connector", `Connection strings may only carry the sslmode parameter, not "${key}"`);
  return assertPublicHostname(decodeURIComponent(u.hostname));
}

export function validateCompanySecret(input: any): CompanySecret {
  if (input?.type === "postgres") {
    const url = String(input.url ?? "");
    if (!/^postgres(ql)?:\/\//.test(url) || url.length > 600) throw bad("invalid_connector", "A database connector needs a postgres:// connection string");
    postgresHost(url);
    return { type: "postgres", url };
  }
  if (input?.type === "rest") {
    const base = assertPublicHttps(String(input.base_url ?? ""));
    const out: CompanySecret = { type: "rest", base_url: base.origin + base.pathname.replace(/\/+$/, "") };
    if (input.header_name) Object.assign(out, authHeader(input));
    return out;
  }
  if (input?.type === "stripe") return { type: "stripe", key: assertRestrictedKey(String(input.key ?? "")).key };
  if (input?.type === "hubspot") {
    const token = String(input.token ?? "").trim();
    if (!/^[A-Za-z0-9._-]{20,400}$/.test(token)) throw bad("invalid_connector", "That does not look like a HubSpot access token");
    return { type: "hubspot", token };
  }
  if (input?.type === "mcp") {
    const url = assertPublicHttps(String(input.url ?? ""));
    const out: CompanySecret = { type: "mcp", url: url.toString() };
    if (input.header_name) Object.assign(out, authHeader(input));
    return out;
  }
  if (input?.type === "preset") return validatePresetSecret(input);
  throw bad("invalid_connector", "type is postgres, rest, stripe, hubspot, mcp or preset");
}
function authHeader(input: any): { header_name: string; header_value: string } {
  if (!/^[A-Za-z0-9-]{1,40}$/.test(input.header_name) || typeof input.header_value !== "string" || input.header_value.length > 4000) throw bad("invalid_connector", "The header name or value is not valid");
  return { header_name: input.header_name, header_value: input.header_value };
}

/** Tried once when a connector is added, so a wrong address or key shows up in the console and not in the first check. */
export async function testCompanySecret(secret: CompanySecret): Promise<void> {
  if (secret.type === "mcp") await mcpProbe(secret);
}

/** HubSpot keeps each record's fields under "properties" and returns only the ones asked for, so the check's own field names are the request. */
const HUBSPOT_TYPE: Record<string, string> = { contacts: "0-1", companies: "0-2", deals: "0-3", tickets: "0-5", products: "0-7", line_items: "0-8", orders: "0-123" };
const HUBSPOT_PATH = /^\/(contacts|companies|deals|tickets|products|line_items|orders)(?:\/([A-Za-z0-9_]{1,60}))?\/\{([A-Za-z0-9_.]+)\}$/;
const HUBSPOT_OWN = new Set(["id", "createdAt", "updatedAt", "archived"]);
async function hubspotRecord(token: string, path: string, named: Record<string, string>, fields: string[]): Promise<Record<string, unknown> | null> {
  const m = HUBSPOT_PATH.exec(path);
  if (!m) throw bad("connector_mismatch", "A HubSpot check reads one record, for example /deals/{deal_id} or /contacts/email/{email}");
  const props = [...new Set(fields.map((f) => f.split(".")[0]))].filter((f) => /^[A-Za-z0-9_]{1,100}$/.test(f) && !HUBSPOT_OWN.has(f));
  const q = new URLSearchParams({ properties: props.join(","), ...(m[2] ? { idProperty: m[2] } : {}) });
  const res = await callJson("api.hubapi.com", `https://api.hubapi.com/crm/v3/objects/${HUBSPOT_TYPE[m[1]]}/${segment(named[m[3]])}?${q}`, { headers: { authorization: `Bearer ${token}` } }, "HubSpot");
  if (res.status === 404) return null;
  const j = res.json;
  if (res.status !== 200 || !j || typeof j !== "object" || typeof j.properties !== "object" || !j.properties) throw unavailable("HubSpot could not be read");
  return { ...j.properties, id: j.id, createdAt: j.createdAt, updatedAt: j.updatedAt, archived: j.archived };
}

/** A parameter value as one path segment. "." and ".." would climb out of the registered path, so they are refused. */
function segment(value: string | undefined): string {
  const v = value ?? "";
  if (!v || v === "." || v === "..") throw bad("invalid_params", "That parameter value cannot be used in an address");
  return encodeURIComponent(v);
}

async function runSql(app: App, connector: string, sql: string, params: string[]): Promise<Record<string, unknown>[]> {
  if (connector === "sample") {
    assertSafeSelect(sql, true);
    return q(sql, params);
  }
  const con = await readConnection(ownerOfApp(app.id), connector);
  if (!con) throw new RelayError("connector_missing", 409, "The data connector for this operation no longer exists");
  const secret = JSON.parse(con.secret) as CompanySecret;
  if (secret.type !== "postgres") throw bad("connector_mismatch", "This operation needs a database connector");
  assertSafeSelect(sql, false);
  await assertResolvesPublic(postgresHost(secret.url));
  const postgres = (await import("postgres")).default;
  const db = postgres(secret.url, { prepare: false, max: 1, idle_timeout: 5, connect_timeout: 8, onnotice: () => {} });
  try {
    return Array.from(await db.begin("read only", (tx) => tx.unsafe(sql, params))) as Record<string, unknown>[];
  } catch {
    throw new RelayError("source_unavailable", 502, "The company database could not be read");
  } finally {
    await db.end({ timeout: 2 }).catch(() => {});
  }
}

type LookupDef = { connector: string; query?: string; path?: string; tool?: string; conditions?: { field: string }[] };

/** Fetch one record for a check. The record stays inside this function's caller (compute) and is never returned to the app. */
export async function lookupRecord(app: App, def: LookupDef, params: string[], named: Record<string, string>): Promise<Record<string, unknown> | null> {
  if (def.query) return (await runSql(app, def.connector, def.query, params))[0] ?? null;
  const con = await readConnection(ownerOfApp(app.id), def.connector);
  if (!con) throw new RelayError("connector_missing", 409, "The data connector for this operation no longer exists");
  const secret = JSON.parse(con.secret) as CompanySecret;
  if (secret.type === "mcp") {
    if (!def.tool) throw bad("connector_mismatch", "This operation needs a tool name for the MCP connector");
    return mcpRecord(secret, def.tool, named);
  }
  if (!def.path) throw bad("connector_mismatch", "This operation needs a path for this connector");
  if (secret.type === "hubspot") return hubspotRecord(secret.token, def.path, named, (def.conditions ?? []).map((c) => c.field));
  const path = def.path.replace(/\{([A-Za-z0-9_.]+)\}/g, (_, k) => segment(named[k]));
  if (secret.type === "stripe") return stripeRecord(secret.key, path);
  if (secret.type === "preset") return presetRecord(secret, def.path, path, (def.conditions ?? []).map((c) => c.field));
  if (secret.type !== "rest") throw bad("connector_mismatch", "This operation needs a REST connector");
  const url = assertPublicHttps(secret.base_url + path);
  const res = await fetchText(url, { maxBytes: 1_000_000, timeoutMs: 8000, headers: { accept: "application/json", ...(secret.header_name ? { [secret.header_name]: secret.header_value ?? "" } : {}) } }).catch(() => {
    throw new RelayError("source_unavailable", 502, "The company API could not be read");
  });
  if (res.status === 404) return null;
  if (res.status !== 200) throw new RelayError("source_unavailable", 502, "The company API could not be read");
  try {
    const j = JSON.parse(res.text);
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null;
  } catch {
    throw new RelayError("source_unavailable", 502, "The company API did not return JSON");
  }
}

export async function scalar(app: App, def: { connector: string; query: string }): Promise<number> {
  const row = (await runSql(app, def.connector, def.query, []))[0];
  const v = row ? Number(Object.values(row)[0]) : NaN;
  if (!isFinite(v)) throw new RelayError("source_unavailable", 502, "The query did not return a number");
  return v;
}
