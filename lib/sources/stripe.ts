import { NO_DEVICE, addConnection, ownerOfSubject } from "../apps";
import { DAY_MS, stripeTestKeys } from "../env";
import { bad } from "../errors";
import { callJson, unavailable } from "./api";
import type { MinTx } from "./transactions";

const HOST = "api.stripe.com";
// UGX is zero-decimal on paper, but Stripe writes it with two extra digits like most currencies, so it is not in this list.
const ZERO_DECIMAL = new Set("bif clp djf gnf jpy kmf krw mga pyg rwf vnd vuv xaf xof xpf".split(" "));
const THREE_DECIMAL = new Set("bhd jod kwd omr tnd".split(" "));
/** Stripe counts in the smallest unit of a currency. */
export const major = (amount: number, currency: string) => { const c = currency.toLowerCase(); return ZERO_DECIMAL.has(c) ? amount : THREE_DECIMAL.has(c) ? amount / 1000 : amount / 100; };

/** Relay only takes keys that Stripe itself limits. A secret key (sk_) can move money, so it is refused before it is used or stored. */
export function assertRestrictedKey(raw: string): { key: string; live: boolean } {
  const key = raw.trim();
  if (/^sk_/.test(key)) throw bad("stripe_key_too_broad", "That is a secret key, which can do everything. Create a restricted key (it starts with rk_) that can only read.");
  if (!/^rk_(test|live)_[A-Za-z0-9]{16,250}$/.test(key)) throw bad("invalid_stripe_key", "A Stripe restricted key starts with rk_live_ or rk_test_");
  return { key, live: key.startsWith("rk_live_") };
}

export const stripeGet = (key: string, pathAndQuery: string) => callJson(HOST, `https://${HOST}/v1${pathAndQuery}`, { headers: { authorization: `Bearer ${key}` } }, "Stripe");

/** What counts as money coming in: payments, less refunds and disputes. Payouts, fees and transfers are not revenue. */
const REVENUE = new Set(["charge", "refund", "dispute", "dispute_reversal", "partial_capture_reversal"]);
const MAX_PAGES = 50;

/**
 * Money that came in since `since`, as one net figure per day in the account's settlement currency.
 * Single payments, customers and descriptions are never kept: a day's payments are added up as they are read.
 * An account with more activity than the page limit gets no answer at all, never a partial one.
 */
export async function stripeRevenue(key: string, since: number): Promise<MinTx[]> {
  const days = new Map<number, number>();
  let after = "";
  for (let page = 0; ; page++) {
    if (page >= MAX_PAGES) throw unavailable("This Stripe account has more activity than Relay can read yet");
    const res = await stripeGet(key, `/balance_transactions?limit=100&created%5Bgte%5D=${Math.floor(since / 1000)}${after ? `&starting_after=${encodeURIComponent(after)}` : ""}`);
    if (res.status === 401 || res.status === 403) throw bad("source_unavailable", "The Stripe key no longer works. Connect Stripe again.");
    if (res.status !== 200 || !Array.isArray(res.json?.data)) throw unavailable("Stripe could not be read");
    const rows = res.json.data as { id?: unknown; amount?: unknown; currency?: unknown; created?: unknown; reporting_category?: unknown }[];
    for (const t of rows) {
      if (!REVENUE.has(String(t.reporting_category)) || typeof t.amount !== "number" || typeof t.created !== "number") continue;
      const day = Math.floor((t.created * 1000) / DAY_MS) * DAY_MS;
      days.set(day, (days.get(day) ?? 0) + major(t.amount, String(t.currency ?? "")));
    }
    if (!res.json.has_more || !rows.length) break;
    after = String(rows[rows.length - 1].id ?? "");
    if (!after) throw unavailable("Stripe could not be read");
  }
  return [...days].filter(([, a]) => a > 0).map(([d, a]) => ({ d, a: Math.round(a * 100) / 100, c: "income" }));
}

/** A person connects their own Stripe account with a restricted key. The key is tried once before it is stored. */
export async function addStripeKey(subjectId: string, raw: string, device = NO_DEVICE) {
  const { key, live } = assertRestrictedKey(raw);
  if (!live && !stripeTestKeys()) throw bad("stripe_test_key", "Test keys hold made-up money and are not accepted here. Use a live restricted key.");
  const res = await stripeGet(key, "/balance_transactions?limit=1");
  if (res.status === 401) throw bad("invalid_stripe_key", "Stripe did not accept that key");
  if (res.status === 403) throw bad("stripe_key_permission", "Give the key read access to Balance, and nothing else");
  if (res.status !== 200) throw unavailable("Stripe could not be read");
  return addConnection(ownerOfSubject(subjectId), "transactions_stripe", live ? "Stripe revenue" : "Stripe revenue (test data)", key, { live, device });
}

/** Stripe writes times in seconds. Relay's conditions compare in milliseconds, so time fields are converted where they are found. */
const isTimeKey = (k: string) => k === "created" || /(_at|_start|_end|_date)$/.test(k);
export function stripeTimes(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) return depth > 6 ? v : v.map((x) => stripeTimes(x, depth + 1));
  if (!v || typeof v !== "object" || depth > 6) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) out[k] = typeof x === "number" && Number.isInteger(x) && x >= 1e9 && x < 1e11 && isTimeKey(k) ? x * 1000 : stripeTimes(x, depth + 1);
  return out;
}

/** The objects a check may look up, one at a time, by id. Lists and searches are not reachable. */
const OBJECT_PATH = /^\/(charges|payment_intents|refunds|disputes|customers|subscriptions|invoices|products|prices|checkout\/sessions)\/[A-Za-z0-9_%.~-]{1,120}$/;
export async function stripeRecord(key: string, path: string): Promise<Record<string, unknown> | null> {
  if (!OBJECT_PATH.test(path)) throw bad("connector_mismatch", "A Stripe check reads one object by id, for example /charges/{charge_id}");
  const res = await stripeGet(key, path);
  if (res.status === 404) return null;
  if (res.status !== 200 || !res.json || typeof res.json !== "object" || Array.isArray(res.json)) throw unavailable("Stripe could not be read");
  return stripeTimes(res.json) as Record<string, unknown>;
}
