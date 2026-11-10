/**
 * Shared plumbing for the release-gate attack tests.
 * Route handlers are called directly, exactly as Next would call them, so the tests see real status codes and bodies.
 */
import { POST as mcpPOST } from "@/app/api/mcp/route";
import { POST as approvePOST } from "@/app/api/connect/[token]/approve/route";
import { POST as denyPOST } from "@/app/api/connect/[token]/deny/route";
import { POST as proposePOST } from "@/app/api/connect/[token]/propose/route";
import { GET as connectGET } from "@/app/api/connect/[token]/route";
import { DELETE as sourceDELETE } from "@/app/api/connect/[token]/sources/[id]/route";
import { POST as sourcesPOST } from "@/app/api/connect/[token]/sources/route";
import { POST as disconnectPOST } from "@/app/api/r/[token]/disconnect/route";
import { POST as revokePOST } from "@/app/api/r/[token]/revoke/route";
import { GET as configGET, PUT as configPUT } from "@/app/api/v1/config/route";
import { POST as agentTokenPOST } from "@/app/api/v1/grants/[id]/agent-token/route";
import { DELETE as grantDELETE, GET as grantGET } from "@/app/api/v1/grants/[id]/route";
import { POST as linkTokensPOST } from "@/app/api/v1/link-tokens/route";
import { POST as operationsPOST } from "@/app/api/v1/operations/[name]/route";
import { GET as receiptGET } from "@/app/api/v1/receipts/[id]/route";
import { getGrant, meterOf } from "@/lib/apps";
import type { EventRow } from "@/lib/audit";
import type { AppConfig, Candidate } from "@/lib/config";
import { q } from "@/lib/db";
import { addDays, utcToWall, ymd } from "@/lib/time";

export const BASE = "http://localhost:3210";
export const TZ = "Europe/Berlin";
export const DAY = 86_400_000;

export type Handler = (req: Request, ctx: any) => Response | Promise<Response>;
export type Res = { status: number; text: string; json: any; headers: Headers };
/** A browser's cookie jar for Relay's origin. The consent routes tie connected sources to the cookie they hand out. */
export type Jar = { cookie?: string };
export const browser = (): Jar => ({});
type CallOpts = { method?: string; path?: string; key?: string | null; body?: unknown; rawBody?: string; params?: Record<string, string>; headers?: Record<string, string>; jar?: Jar };

/** Every response body the tests ever received, so a test can search all of them for planted secrets. */
export const transcript: string[] = [];

export async function call(handler: Handler, opts: CallOpts = {}): Promise<Res> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.key) headers.authorization = `Bearer ${opts.key}`;
  if (opts.jar?.cookie) headers.cookie = opts.jar.cookie;
  const hasBody = opts.body !== undefined || opts.rawBody !== undefined;
  if (hasBody) headers["content-type"] = "application/json";
  const req = new Request(`${BASE}${opts.path ?? "/"}`, { method: opts.method ?? (hasBody ? "POST" : "GET"), headers, body: hasBody ? opts.rawBody ?? JSON.stringify(opts.body) : undefined });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) });
  const set = res.headers.get("set-cookie");
  if (set && opts.jar) opts.jar.cookie = set.split(";")[0];
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  transcript.push(text);
  return { status: res.status, text, json, headers: res.headers };
}

const enc = encodeURIComponent;
/** The public HTTP surface, one function per route. */
export const api = {
  linkToken: (key: string | null, body: unknown) => call(linkTokensPOST, { path: "/api/v1/link-tokens", key, body }),
  run: (key: string | null, name: string, grant_id: unknown, input: unknown) => call(operationsPOST, { path: `/api/v1/operations/${enc(name)}`, key, body: { grant_id, input }, params: { name } }),
  grant: (key: string | null, id: string) => call(grantGET, { path: `/api/v1/grants/${enc(id)}`, key, params: { id } }),
  revokeGrant: (key: string | null, id: string) => call(grantDELETE, { method: "DELETE", path: `/api/v1/grants/${enc(id)}`, key, params: { id } }),
  agentToken: (key: string | null, id: string) => call(agentTokenPOST, { path: `/api/v1/grants/${enc(id)}/agent-token`, key, body: {}, params: { id } }),
  receipt: (key: string | null, id: string) => call(receiptGET, { path: `/api/v1/receipts/${enc(id)}`, key, params: { id } }),
  getConfig: (key: string | null) => call(configGET, { path: "/api/v1/config", key }),
  putConfig: (key: string | null, config: unknown) => call(configPUT, { method: "PUT", path: "/api/v1/config", key, body: config }),
  // The consent screen's own routes. `jar` is the browser they are called from; without one the caller is not the person's browser.
  connect: (token: string, jar?: Jar) => call(connectGET, { path: `/api/connect/${enc(token)}`, params: { token }, jar }),
  addSource: (token: string, body: unknown, jar?: Jar) => call(sourcesPOST, { path: `/api/connect/${enc(token)}/sources`, body, params: { token }, jar }),
  removeSource: (token: string, id: string, jar?: Jar) => call(sourceDELETE, { method: "DELETE", path: `/api/connect/${enc(token)}/sources/${enc(id)}`, params: { token, id }, jar }),
  propose: (token: string, jar?: Jar) => call(proposePOST, { path: `/api/connect/${enc(token)}/propose`, body: {}, params: { token }, jar }),
  approve: (token: string, body: unknown = { days: 30, timezone: TZ }, jar?: Jar) => call(approvePOST, { path: `/api/connect/${enc(token)}/approve`, body, params: { token }, jar }),
  deny: (token: string, jar?: Jar) => call(denyPOST, { path: `/api/connect/${enc(token)}/deny`, body: {}, params: { token }, jar }),
  receiptRevoke: (receiptToken: string, grant_id: string) => call(revokePOST, { path: `/api/r/${enc(receiptToken)}/revoke`, body: { grant_id }, params: { token: receiptToken } }),
  receiptDisconnect: (receiptToken: string, connection_id: string) => call(disconnectPOST, { path: `/api/r/${enc(receiptToken)}/disconnect`, body: { connection_id }, params: { token: receiptToken } }),
  mcp: (token: string | null, method: string, params?: unknown, headers?: Record<string, string>) => call(mcpPOST, { path: "/api/mcp", key: token, body: { jsonrpc: "2.0", id: 1, method, params }, headers }),
  mcpRaw: (opts: CallOpts) => call(mcpPOST, { path: "/api/mcp", ...opts }),
};
export const toolCall = (token: string | null, name: string, args: unknown) => api.mcp(token, "tools/call", { name, arguments: args });

/** The whole consent flow over HTTP, the way a browser would do it: link token, sources, approve. */
export async function consentOverHttp(apiKey: string, body: Record<string, unknown>, sources: Record<string, unknown>[], approveBody: Record<string, unknown> = { days: 30, timezone: TZ }, jar: Jar = browser()) {
  const lt = await api.linkToken(apiKey, body);
  if (lt.status !== 201) throw new Error(`link token refused: ${lt.text}`);
  const token: string = lt.json.link_token;
  const connections: string[] = [];
  for (const s of sources) {
    const r = await api.addSource(token, { timezone: TZ, ...s }, jar);
    if (r.status !== 201) throw new Error(`source refused: ${r.text}`);
    connections.push(r.json.id);
  }
  const ap = await api.approve(token, approveBody, jar);
  if (ap.status !== 201) throw new Error(`approve refused: ${ap.text}`);
  return { linkToken: token, subjectId: lt.json.subject_id as string, grantId: ap.json.grant_id as string, receiptToken: String(ap.json.receipt_url).split("/r/")[1], jar, connections };
}

// ---------- database views ----------
export const allEvents = () => q<EventRow>("select * from events order by chain asc, seq asc");
export const grantEvents = (grantId: string, type?: string) =>
  q<EventRow>(`select * from events where grant_id = $1 ${type ? "and type = $2" : ""} order by ts asc, seq asc`, type ? [grantId, type] : [grantId]);
export const chainEvents = (chain: string) => q<EventRow>("select * from events where chain = $1 order by seq asc", [chain]);
/** Where a grant's budget and cached answers are kept: the person (per app) for person grants, the grant itself for policy grants. */
export async function meterId(grantId: string): Promise<string> {
  const g = await getGrant(grantId);
  if (!g) throw new Error(`no grant ${grantId}`);
  return (await meterOf(g)).id;
}
export const answersOf = async (grantId: string, operation?: string) =>
  count("answers", operation ? "grant_id = $1 and operation = $2" : "grant_id = $1", operation ? [await meterId(grantId), operation] : [await meterId(grantId)]);
export async function ledgerOf(grantId: string, operation?: string): Promise<{ bits: number; calls: number }> {
  const meter = await meterId(grantId);
  const rows = await q<{ bits: number; calls: number }>(`select bits, calls from ledger where grant_id = $1 ${operation ? "and operation = $2" : ""}`, operation ? [meter, operation] : [meter]);
  return { bits: rows.reduce((s, r) => s + Number(r.bits), 0), calls: rows.reduce((s, r) => s + Number(r.calls), 0) };
}
export async function count(table: "events" | "answers" | "grants" | "link_tokens" | "connections" | "ledger", where = "true", params: unknown[] = []): Promise<number> {
  return Number((await q<{ n: number }>(`select count(*)::int as n from ${table} where ${where}`, params))[0].n);
}
/** Everything Relay stores in the clear, as one string. Encrypted columns are left out on purpose. */
export async function plaintextDump(): Promise<string> {
  const parts: string[] = [];
  for (const sql of [
    "select * from events", "select * from answers", "select * from ledger", "select * from grants", "select * from link_tokens",
    "select * from subjects", "select id, account_id, name, mode, origins, config from apps", "select id, owner, kind, label, meta from connections",
  ]) parts.push(JSON.stringify(await q(sql)));
  return parts.join("\n");
}

// ---------- dates ----------
/** YYYY-MM-DD in a time zone, `offset` days from now. Uses the (possibly faked) clock. */
export function dayIn(offset = 0, tz = TZ, now = Date.now()): string {
  const w = utcToWall(now, tz);
  return ymd(addDays(w.y, w.m, w.d, offset));
}
export const compact = (day: string) => day.replace(/-/g, "");

// ---------- fixtures ----------
const TRIP_LABELS: [string, string][] = [
  ["Mountain hut hike", "Three days of alpine trails and huts, vegetarian half board."],
  ["City museum tour", "Guided queues through the big museums."],
  ["Beach resort", "All-inclusive resort on a busy sandy beach."],
  ["Kayak and cabin", "Quiet waterways by kayak and a lakeside cabin."],
  ["Shopping trip", "Outlets and design stores with a personal shopper."],
  ["Club weekend", "Nightclubs and DJ sets until sunrise."],
  ["Cycling the valley", "Two easy days by bike with vineyard stops."],
  ["Food weekend", "Markets, restaurants and wine bars in the old town."],
];
export function items(prefix: string, n = 8): Candidate[] {
  return Array.from({ length: n }, (_, i) => {
    const [label, description] = TRIP_LABELS[i % TRIP_LABELS.length];
    return { id: `${prefix}-${i + 1}`, label: i < TRIP_LABELS.length ? label : `${label} ${i + 1}`, description };
  });
}
export const candidateSet = (prefix: string, n = 8, title = `Trips ${prefix}`) => ({ title, items: items(prefix, n) });
export const personalTotal = (category: string, buckets: number[], title = `Spend on ${category}`): NonNullable<AppConfig["aggregates"]>[string] =>
  ({ title, kind: "personal", direction: "spend", category, months: 3, metric: "monthly_average", buckets });
export const profileForm = (attributes = 2, options = 3, title = "Basics"): NonNullable<AppConfig["profiles"]>[string] => ({
  title,
  attributes: Array.from({ length: attributes }, (_, a) => ({ key: `attr-${a + 1}`, label: `Attribute ${a + 1}`, options: Array.from({ length: options }, (_, o) => ({ id: `opt-${o + 1}`, label: `Option ${a + 1}.${o + 1}` })) })),
});
/** A company check on the sample orders table with `codes` distinct failure codes. */
export function orderCheck(codes: number, connector = "sample"): NonNullable<AppConfig["checks"]>[string] {
  return {
    title: "Order check", connector,
    query: "select status, total, final_sale from demo_orders where order_id = $1",
    params: { order_id: { pattern: "NW-[0-9]{4}" } },
    conditions: Array.from({ length: codes }, (_, i) => ({ field: i === 0 ? "status" : "total", op: i === 0 ? "eq" : "gte", value: i === 0 ? "delivered" : i, fail: `reason_${i + 1}` })),
  };
}
export const settle = () => new Promise<void>((r) => setImmediate(r));
