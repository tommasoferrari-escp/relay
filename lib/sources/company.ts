import { type App, ownerOfApp, readConnection } from "../apps";
import { assertSafeSelect } from "../config";
import { q } from "../db";
import { RelayError, bad } from "../errors";
import { assertPublicHostname, assertPublicHttps, assertResolvesPublic, fetchText } from "../net";

export type CompanySecret = { type: "postgres"; url: string } | { type: "rest"; base_url: string; header_name?: string; header_value?: string };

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
    if (input.header_name) {
      if (!/^[A-Za-z0-9-]{1,40}$/.test(input.header_name) || typeof input.header_value !== "string" || input.header_value.length > 4000) throw bad("invalid_connector", "The header name or value is not valid");
      out.header_name = input.header_name;
      out.header_value = input.header_value;
    }
    return out;
  }
  throw bad("invalid_connector", "type is postgres or rest");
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

/** Fetch one record for a check. The record stays inside this function's caller (compute) and is never returned to the app. */
export async function lookupRecord(app: App, def: { connector: string; query?: string; path?: string }, params: string[], named: Record<string, string>): Promise<Record<string, unknown> | null> {
  if (def.query) return (await runSql(app, def.connector, def.query, params))[0] ?? null;
  const con = await readConnection(ownerOfApp(app.id), def.connector);
  if (!con) throw new RelayError("connector_missing", 409, "The data connector for this operation no longer exists");
  const secret = JSON.parse(con.secret) as CompanySecret;
  if (secret.type !== "rest" || !def.path) throw bad("connector_mismatch", "This operation needs a REST connector");
  const path = def.path.replace(/\{([A-Za-z0-9_.]+)\}/g, (_, k) => encodeURIComponent(named[k] ?? ""));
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
