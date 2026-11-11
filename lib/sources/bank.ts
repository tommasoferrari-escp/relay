import { createSign } from "node:crypto";
import { DAY_MS, bankConfig } from "../env";
import { RelayError, bad } from "../errors";
import { callJson, jsonBody, unavailable } from "./api";
import { type MinTx, categorise } from "./transactions";

/**
 * Bank accounts through Enable Banking, an account information service licensed in the EU. The person signs in at their
 * own bank; Relay never sees the bank login. Relay holds a session id, which only works together with this deployment's key.
 */
const HOST = "api.enablebanking.com";
export const BANK_COUNTRIES = ["AT", "BE", "DE", "DK", "EE", "ES", "FI", "FR", "IE", "IT", "LT", "LU", "LV", "NL", "NO", "PL", "PT", "SE"] as const;

const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");
/** Every call carries a short-lived token signed with the application's private key. It names the application, never a person. */
export function bankJwt(now = Date.now()): string {
  const b = bankConfig();
  if (!b.enabled) throw bad("bank_not_configured", "Bank accounts are not configured on this deployment");
  const iat = Math.floor(now / 1000);
  const head = `${b64(JSON.stringify({ typ: "JWT", alg: "RS256", kid: b.appId }))}.${b64(JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat, exp: iat + 600 }))}`;
  return `${head}.${b64(createSign("RSA-SHA256").update(head).sign(b.privateKey))}`;
}
const call = (path: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) =>
  callJson(HOST, `https://${HOST}${path}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${bankJwt()}` }, timeoutMs: 15_000, maxBytes: 6_000_000 }, "The bank service");

export type Bank = { name: string; country: string; days: number };
const banks = new Map<string, { at: number; list: Bank[] }>();
/** Banks a private person can connect in one country, with how long each lets a consent last. Kept for an hour. */
export async function listBanks(country: string): Promise<Bank[]> {
  if (!(BANK_COUNTRIES as readonly string[]).includes(country)) throw bad("unknown_country", "That country is not supported");
  const hit = banks.get(country);
  if (hit && Date.now() - hit.at < 3600_000) return hit.list;
  const res = await call(`/aspsps?country=${country}&psu_type=personal`);
  if (res.status !== 200 || !Array.isArray(res.json?.aspsps)) throw unavailable("The list of banks could not be read");
  const list = (res.json.aspsps as { name?: unknown; country?: unknown; psu_types?: unknown; maximum_consent_validity?: unknown }[])
    .filter((a) => typeof a.name === "string" && a.name.length <= 80 && a.country === country && (!Array.isArray(a.psu_types) || a.psu_types.includes("personal")))
    .map((a) => ({ name: a.name as string, country, days: Math.max(1, Math.floor((typeof a.maximum_consent_validity === "number" ? a.maximum_consent_validity : 90 * 86_400) / 86_400)) }))
    .sort((x, y) => x.name.localeCompare(y.name));
  banks.set(country, { at: Date.now(), list });
  return list;
}

/** Start a sign-in at the person's bank. The bank must be one from the list, so nothing typed by hand reaches the bank service. */
export async function bankAuthorizeUrl(state: string, redirectUri: string, country: string, bankName: string): Promise<string> {
  const bank = (await listBanks(country)).find((x) => x.name === bankName);
  if (!bank) throw bad("unknown_bank", "Pick a bank from the list");
  // Relay's longest approval is 90 days. A bank that allows less gets less; an hour is kept in hand for clock differences.
  const validUntil = new Date(Date.now() + Math.min(90, bank.days) * DAY_MS - 3600_000).toISOString();
  const res = await call("/auth", jsonBody({ access: { valid_until: validUntil }, aspsp: { name: bank.name, country }, state, redirect_url: redirectUri, psu_type: "personal" }));
  const url = res.json?.url;
  if (res.status !== 200 || typeof url !== "string" || !/^https:\/\//.test(url)) throw unavailable("The bank sign-in could not be started");
  return url;
}

export type BankSecret = { session: string; accounts: string[]; bank: string };
export async function bankConnect(code: string): Promise<{ secret: BankSecret; label: string }> {
  const res = await call("/sessions", jsonBody({ code }));
  const j = res.json;
  if (res.status !== 200 || typeof j?.session_id !== "string" || !Array.isArray(j.accounts)) throw bad("bank_failed", "The bank did not return access. Try connecting again.");
  // An account without an id is closed or blocked and cannot be read.
  const accounts = (j.accounts as { uid?: unknown }[]).map((a) => a.uid).filter((u): u is string => typeof u === "string" && /^[A-Za-z0-9-]{8,64}$/.test(u)).slice(0, 10);
  if (!accounts.length) throw bad("bank_failed", "No account was shared. Try connecting again.");
  const bank = typeof j.aspsp?.name === "string" ? j.aspsp.name.replace(/[^\p{L}\p{N} .&'-]/gu, "").slice(0, 40) : "";
  return { secret: { session: j.session_id, accounts, bank }, label: bank ? `Bank account (${bank})` : "Bank account" };
}

const ENDED = new Set(["EXPIRED_SESSION", "REVOKED_SESSION", "CLOSED_SESSION", "SESSION_DOES_NOT_EXIST", "WRONG_SESSION_STATUS", "ACCOUNT_DOES_NOT_EXIST", "UNAUTHORIZED_ACCESS"]);
const MAX_PAGES = 60;

/**
 * Booked transactions since `since`, reduced as they are read to date, signed amount and category.
 * The other party's name and the payment text are used once, to pick the category, and are not kept.
 */
export async function bankTransactions(secret: BankSecret, since: number): Promise<MinTx[]> {
  const out: MinTx[] = [];
  const from = new Date(since).toISOString().slice(0, 10);
  for (const account of secret.accounts) {
    let key = "";
    for (let page = 0; ; page++) {
      if (page >= MAX_PAGES) throw unavailable("This account has more transactions than Relay can read yet");
      const res = await call(`/accounts/${encodeURIComponent(account)}/transactions?date_from=${from}${key ? `&continuation_key=${encodeURIComponent(key)}` : ""}`);
      if (res.status !== 200 || !Array.isArray(res.json?.transactions)) {
        const code = String(res.json?.error ?? "");
        if (ENDED.has(code)) throw bad("source_unavailable", "Access to the bank account has ended. Connect it again.");
        if (code === "ASPSP_RATE_LIMIT_EXCEEDED") throw new RelayError("source_unavailable", 502, "The bank allows only a few reads a day. Try again tomorrow.");
        throw unavailable("The bank account could not be read");
      }
      for (const t of res.json.transactions as { transaction_amount?: { amount?: unknown }; credit_debit_indicator?: unknown; status?: unknown; booking_date?: unknown; value_date?: unknown; transaction_date?: unknown; creditor?: { name?: unknown }; debtor?: { name?: unknown }; remittance_information?: unknown }[]) {
        if (t.status !== "BOOK") continue;
        const abs = Math.abs(parseFloat(String(t.transaction_amount?.amount ?? "")));
        const d = Date.parse(String(t.booking_date ?? t.value_date ?? t.transaction_date ?? ""));
        const sign = t.credit_debit_indicator === "CRDT" ? 1 : t.credit_debit_indicator === "DBIT" ? -1 : 0;
        if (!isFinite(abs) || abs === 0 || isNaN(d) || !sign) continue;
        const a = sign * Math.round(abs * 100) / 100;
        const text = [sign < 0 ? t.creditor?.name : t.debtor?.name, ...(Array.isArray(t.remittance_information) ? t.remittance_information : [])].filter((x) => typeof x === "string").join(" ").slice(0, 400);
        out.push({ d, a, c: categorise(text, a) });
      }
      // An empty page with a key still means there is more.
      key = typeof res.json.continuation_key === "string" ? res.json.continuation_key : "";
      if (!key) break;
    }
  }
  return out;
}
