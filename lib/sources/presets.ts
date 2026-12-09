import { bad } from "../errors";
import { assertPublicHostname } from "../net";
import { callJson, form, jsonBody, unavailable } from "./api";
import { PRESETS } from "./preset-list";

/**
 * Tool presets: one small description per outside tool, so a company can point a check at a record in that tool
 * with nothing but a read key. A preset fixes the host, how the key is sent and which single records may be read.
 * Every preset was written from the tool's public API reference; see `live` for the ones run against the real service.
 */
export type PresetGroup = "Payments and billing" | "Shops and shipping" | "Support" | "Sales and marketing" | "People and payroll" | "Accounting and banking" | "Tables and work";

/** A header that carries the credential. `{token}` and `{user}` are filled in; `basic` encodes the filled value as HTTP Basic. */
export type AuthHeader = { name: string; value: string; basic?: boolean };
export type PresetObject = {
  /** The tool's own path to one record. `{...}` marks a segment the check supplies: a parameter or a fixed id. */
  path: string;
  /** Where the record sits in the response, as a dot path ("data", "order", "objects.0"). Empty: the response is the record. */
  at?: string;
  /** A key inside the record whose fields are also offered at the top ("attributes", "fields"). */
  lift?: string;
  /** Fixed query string the tool needs to return readable fields. */
  query?: string;
  /** Query parameter that takes the list of fields to return; Relay sends the fields the check names. */
  fields?: string;
  /** The field list takes whole dotted names ("assignee.name") and not only the first part. */
  fieldPaths?: boolean;
  /** For tools that answer over GraphQL: the fixed question Relay asks, with the record's id (the last path segment) as `$id`. */
  graphql?: { path: string; query: string; idPrefix?: string };
  /** Statuses other than 404 that mean "no such record". */
  missing?: number[];
};
export type Preset = {
  id: string;
  name: string;
  group: PresetGroup;
  /** The one host Relay will call. `{account}` is the company's own name at the tool. */
  host: string;
  /** Path in front of every object path ("/api/v2"). */
  prefix?: string;
  account?: { label: string; hint: string };
  user?: { label: string; hint: string };
  /** What the tool calls the credential, and the narrowest kind to create. */
  credential: string;
  auth: AuthHeader[];
  /** For tools that hand out a short-lived token for a client id and secret: where to get it. */
  exchange?: { path: string; send: "basic" | "form"; extra?: Record<string, string> };
  headers?: Record<string, string>;
  objects: PresetObject[];
  /** Field names that hold a time in unix seconds; Relay turns them into milliseconds so date conditions work. */
  seconds?: RegExp;
  /** Field names that hold a time in milliseconds written as text; Relay turns them into numbers. */
  millis?: RegExp;
  docs: string;
  /**
   * How far the preset has been proven. "docs": written from the API reference only. "wire": the real service answered at this
   * address and understood how the key is sent (it refused a made-up key). "live": a check ran against the real service.
   */
  proof?: Proof;
  /**
   * The tool's own published API description (OpenAPI) that this entry was compared with: the path exists and is read with GET,
   * the description declares the way the key is sent, and the record sits where `at` and `lift` say. It proves the entry agrees
   * with what the tool publishes, not that a real account answers that way.
   */
  spec?: string;
};
export type Proof = "docs" | "wire" | "live";

export type PresetSecret = { type: "preset"; preset: string; token: string; user?: string; account?: string };

export const presetById = (id: string): Preset | undefined => PRESETS.find((p) => p.id === id);

const PRINTABLE = /^[\x21-\x7e]+$/;
const ACCOUNT = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function validatePresetSecret(input: any): PresetSecret {
  const preset = presetById(String(input?.preset ?? ""));
  if (!preset) throw bad("invalid_connector", "That tool is not on the list");
  const token = String(input.token ?? "").trim();
  if (token.length < 6 || token.length > 4000 || !PRINTABLE.test(token)) throw bad("invalid_connector", `That does not look like a ${preset.name} key`);
  const out: PresetSecret = { type: "preset", preset: preset.id, token };
  if (preset.user) {
    const user = String(input.user ?? "").trim();
    if (!user || user.length > 200 || !PRINTABLE.test(user)) throw bad("invalid_connector", `${preset.name} also needs: ${preset.user.label.toLowerCase()}`);
    out.user = user;
  }
  if (preset.account) {
    const account = String(input.account ?? "").trim().toLowerCase();
    if (!ACCOUNT.test(account)) throw bad("invalid_connector", `${preset.name} needs: ${preset.account.label.toLowerCase()} (letters, digits and hyphens only)`);
    out.account = account;
  }
  hostOf(preset, out);
  return out;
}

function hostOf(preset: Preset, secret: PresetSecret): string {
  return assertPublicHostname(preset.host.replace("{account}", secret.account ?? ""));
}

/** A check path fits an object when every fixed segment is the same and every `{...}` segment is a parameter or a plain id. */
const SLOT = "(?:\\{[A-Za-z0-9_.]+\\}|[A-Za-z0-9_-][A-Za-z0-9_.-]{0,79})";
const fits = (template: string, path: string) =>
  new RegExp("^" + template.split(/\{[^}]+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(SLOT) + "$").test(path);
export const objectFor = (preset: Preset, path: string): PresetObject | undefined => preset.objects.find((o) => fits(o.path, path));

/** One pass, with the values taken as they are: a "$" or a "{user}" inside a key is part of the key, never an instruction. */
const fill = (value: string, secret: { token: string; user?: string }) => value.replace(/\{(token|user)\}/g, (_, k) => (k === "token" ? secret.token : secret.user ?? ""));
function authHeaders(preset: Preset, secret: { token: string; user?: string }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const h of preset.auth) out[h.name] = h.basic ? `Basic ${Buffer.from(fill(h.value, secret)).toString("base64")}` : fill(h.value, secret);
  return out;
}

/** Client id and secret in, short-lived token out. Nothing is kept: the next check asks again. */
async function exchange(preset: Preset, host: string, secret: PresetSecret): Promise<string> {
  const x = preset.exchange!;
  const fields = { grant_type: "client_credentials", ...x.extra, ...(x.send === "form" ? { client_id: secret.user ?? "", client_secret: secret.token } : {}) };
  const init = form(fields);
  if (x.send === "basic") Object.assign(init.headers, { authorization: `Basic ${Buffer.from(`${secret.user ?? ""}:${secret.token}`).toString("base64")}` });
  const res = await callJson(host, `https://${host}${x.path}`, init, preset.name);
  const token = res.json?.access_token;
  if (res.status !== 200 || typeof token !== "string" || !PRINTABLE.test(token)) throw unavailable(`${preset.name} did not accept the client id and secret`);
  return token;
}

const dig = (value: unknown, path: string | undefined): unknown => (path ? path.split(".").reduce<any>((o, k) => (o && typeof o === "object" ? o[k] : undefined), value) : value);

/**
 * Times as the check's date conditions expect them, at any depth: unix seconds become milliseconds on the `seconds` keys,
 * and milliseconds written as text become numbers on the `millis` keys. Everything else is left alone.
 */
export function readTimes(value: unknown, seconds?: RegExp, millis?: RegExp): unknown {
  if (Array.isArray(value)) return value.map((v) => readTimes(v, seconds, millis));
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === "number" && seconds?.test(k) && v > 0 && v < 1e11) out[k] = v * 1000;
    else if (typeof v === "string" && millis?.test(k) && /^\d{12,14}$/.test(v)) out[k] = Number(v);
    else out[k] = readTimes(v, seconds, millis);
  }
  return out;
}

/**
 * One record from a preset tool. `path` is the check's registered path with parameters already filled in as single segments,
 * `registered` the same path as the company wrote it; only the registered form decides which object is read.
 */
export async function presetRecord(secret: PresetSecret, registered: string, path: string, fields: string[]): Promise<Record<string, unknown> | null> {
  const preset = presetById(secret.preset);
  if (!preset) throw bad("connector_mismatch", "This connector's tool is no longer supported");
  const object = objectFor(preset, registered);
  if (!object) throw bad("connector_mismatch", `A ${preset.name} check reads one record, for example ${preset.objects[0].path}`);
  const host = hostOf(preset, secret);
  const auth = preset.exchange ? authHeaders(preset, { token: await exchange(preset, host, secret) }) : authHeaders(preset, secret);
  const headers = { ...preset.headers, ...auth };
  const base = `https://${host}${preset.prefix ?? ""}`;
  let res;
  if (object.graphql) {
    const id = (object.graphql.idPrefix ?? "") + decodeURIComponent(path.split("/").pop() ?? "");
    res = await callJson(host, base + object.graphql.path, jsonBody({ query: object.graphql.query, variables: { id } }, headers), preset.name);
  } else {
    const query = new URLSearchParams(object.query ?? "");
    if (object.fields) {
      // The tool returns only the fields it is asked for, so the check's own field names are the request. A lifted field is asked for by its own name.
      const own = (f: string) => (object.lift && f.startsWith(`${object.lift}.`) ? f.slice(object.lift.length + 1) : f);
      const names = [...new Set(fields.map((f) => (object.fieldPaths ? own(f) : own(f).split(".")[0])))].filter((f) => /^[A-Za-z0-9_.]{1,100}$/.test(f));
      if (names.length) query.set(object.fields, names.join(","));
    }
    const q = query.toString();
    res = await callJson(host, `${base}${path}${q ? `?${q}` : ""}`, { headers }, preset.name);
  }
  if (res.status === 404 || object.missing?.includes(res.status)) return null;
  if (res.status === 401 || res.status === 403) throw unavailable(`${preset.name} did not accept the key`);
  if (res.status !== 200) throw unavailable(`${preset.name} could not be read`);
  const found = dig(res.json, object.at);
  if (found === undefined || found === null) return null;
  if (typeof found !== "object" || Array.isArray(found)) throw unavailable(`${preset.name} did not return one record`);
  let record = found as Record<string, unknown>;
  const lifted = object.lift ? record[object.lift] : undefined;
  if (lifted && typeof lifted === "object" && !Array.isArray(lifted)) record = { ...(lifted as Record<string, unknown>), ...record };
  return preset.seconds || preset.millis ? (readTimes(record, preset.seconds, preset.millis) as Record<string, unknown>) : record;
}

/** What the console and the docs show about a preset. No function or pattern in it, so it can be handed to the browser. */
export type PresetCard = { id: string; name: string; group: PresetGroup; account?: Preset["account"]; user?: Preset["user"]; credential: string; example: string; paths: string[]; docs: string; proof: Proof; spec?: string };
export const presetCards = (): PresetCard[] =>
  PRESETS.map((p) => ({ id: p.id, name: p.name, group: p.group, account: p.account, user: p.user, credential: p.credential, example: p.objects[0].path, paths: p.objects.map((o) => o.path), docs: p.docs, proof: p.proof ?? "docs", spec: p.spec }));
/** How many different tools the list covers. A tool with one entry per region counts once. */
export const presetToolCount = (): number => new Set(PRESETS.map((p) => p.name.replace(/ \((US|EU)\)$/, ""))).size;
export const PROOF_TEXT: Record<Proof, string> = {
  docs: "Written from the tool's API reference. Not yet run against the live service.",
  wire: "The live service answered at this address and refused a made-up key, so the address and key format are right. Not yet run with a real key.",
  live: "Run against the live service.",
};
export const SPEC_TEXT = "Its address, key format and record shape match the API description the tool publishes.";
