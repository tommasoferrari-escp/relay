import { NO_DEVICE, addConnection, ownerOfSubject, readConnections } from "../apps";
import { RelayError, bad } from "../errors";
import { DAY_MS } from "../env";
import { type BankSecret, bankTransactions } from "./bank";
import { stripeRevenue } from "./stripe";

/** A bank row reduced to date, signed amount and category. The merchant text is dropped right after categorising. */
export type MinTx = { d: number; a: number; c: string };

const RULES: [string, RegExp][] = [
  ["groceries", /rewe|edeka|lidl|aldi|penny|netto|kaufland|carrefour|mercadona|esselunga|conad|coop|tesco|sainsbury|whole ?foods|supermarkt|supermarket|grocer|bio company|dm-drogerie|rossmann/],
  ["eating_out", /restaurant|ristorante|trattoria|pizzeria|cafe|caffe|coffee|starbucks|mcdonald|burger|lieferando|deliveroo|uber ?eats|wolt|glovo|bar |bistro|kebab|sushi|bakery|baeckerei|bäckerei/],
  ["transport", /bvg|deutsche bahn|db vertrieb|db fernverkehr|trenitalia|renfe|sncf|uber|bolt|free ?now|lime|tier |shell|aral|esso|total ?energies|tankstelle|fuel|parking|metro|tfl|flixbus/],
  ["housing", /miete|rent|hausverwaltung|landlord|affitto|alquiler|wohnung|mortgage|hypothek/],
  ["utilities", /vattenfall|e\.?on|strom|gas |stadtwerke|enel|iberdrola|telekom|vodafone|o2 |telefonica|internet|rundfunk|wasser|electric|energy|broadband/],
  ["subscriptions", /netflix|spotify|disney|apple\.com|icloud|google ?one|youtube|amazon prime|audible|notion|github|openai|anthropic|adobe|dropbox|nyt|zeit |abo |subscription|membership|urban sports|gym|fitness/],
  ["travel", /airbnb|booking\.com|hotel|hostel|ryanair|easyjet|lufthansa|eurowings|vueling|iberia|klm|airline|flug|flight|expedia|trainline/],
  ["health", /apotheke|pharmacy|farmacia|arzt|doctor|dentist|zahnarzt|klinik|hospital|physio|optiker|krankenkasse/],
  ["shopping", /amazon|zalando|h&m|zara|ikea|mediamarkt|saturn|decathlon|uniqlo|ebay|vinted|etsy|otto |shop|store/],
];
// A keyword only counts at the start of a word, so "tfl" does not match inside "netflix" and "rent" does not match inside "parent".
const WORD_RULES: [string, RegExp][] = RULES.map(([cat, re]) => [cat, new RegExp(`(?<![a-z0-9])(?:${re.source})`)]);
export function categorise(description: string, amount: number): string {
  if (amount > 0) return "income";
  const s = ` ${description.toLowerCase()} `;
  for (const [cat, re] of WORD_RULES) if (re.test(s)) return cat;
  return "other";
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += ch; }
    else if (ch === '"') inQ = true;
    else if (ch === sep) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}
function parseAmount(raw: string): number | null {
  let s = raw.replace(/[^\d,.\-+()]/g, "");
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || s.includes("-");
  s = s.replace(/[()+\-]/g, "");
  const lastComma = s.lastIndexOf(","), lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = parseFloat(s);
  return isFinite(n) ? (neg ? -n : n) : null;
}
function parseDate(raw: string): number | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/.exec(s);
  if (m) return Date.UTC(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1]);
  const t = Date.parse(s);
  return isNaN(t) ? null : t;
}
const find = (headers: string[], names: RegExp) => headers.findIndex((h) => names.test(h.toLowerCase()));

/** Parse a bank export (CSV) into minimal rows. Works with common German, Italian, Spanish and English column names. */
export function parseBankCsv(text: string): MinTx[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const headerIdx = lines.findIndex((l) => /date|datum|data|fecha|buchung|valuta/i.test(l) && /amount|betrag|importo|importe|umsatz|debit|credit|soll|haben/i.test(l));
  if (headerIdx < 0) throw bad("not_a_bank_export", "Could not find date and amount columns in that file");
  const sep = [";", ",", "\t"].sort((a, b) => lines[headerIdx].split(b).length - lines[headerIdx].split(a).length)[0];
  const headers = splitCsvLine(lines[headerIdx], sep);
  const iDate = find(headers, /^(date|datum|data|fecha|buchungstag|buchungsdatum|booking date|completed date|started date|valuta|transaction date)/);
  const iAmount = find(headers, /^(amount|betrag|importo|importe|umsatz|value)/);
  const iDebit = find(headers, /^(debit|soll|uscite|cargo|paid out|withdrawal)/), iCredit = find(headers, /^(credit|haben|entrate|abono|paid in|deposit)/);
  const iDesc = find(headers, /(description|verwendungszweck|buchungstext|descrizione|concepto|payee|merchant|name|empf|beguenstigter|begünstigter|details|reference|counterparty)/);
  if (iDate < 0 || (iAmount < 0 && iDebit < 0 && iCredit < 0)) throw bad("not_a_bank_export", "Could not find date and amount columns in that file");
  const out: MinTx[] = [];
  for (const line of lines.slice(headerIdx + 1, headerIdx + 20001)) {
    const cells = splitCsvLine(line, sep);
    const d = parseDate(cells[iDate] ?? "");
    let a: number | null = iAmount >= 0 ? parseAmount(cells[iAmount] ?? "") : null;
    if (a === null) {
      const debit = iDebit >= 0 ? parseAmount(cells[iDebit] ?? "") : null, credit = iCredit >= 0 ? parseAmount(cells[iCredit] ?? "") : null;
      if (debit) a = -Math.abs(debit); else if (credit) a = Math.abs(credit);
    }
    if (d === null || a === null || a === 0) continue;
    out.push({ d, a: Math.round(a * 100) / 100, c: categorise(iDesc >= 0 ? cells[iDesc] ?? "" : "", a) });
  }
  if (!out.length) throw bad("not_a_bank_export", "No transactions were found in that file");
  return out;
}

export async function addBankCsv(subjectId: string, name: string, text: string, device = NO_DEVICE) {
  if (text.length > 4_000_000) throw bad("too_large", "Bank exports up to 4 MB are supported");
  const tx = parseBankCsv(text);
  return addConnection(ownerOfSubject(subjectId), "transactions_upload", name.slice(0, 80) || "Bank export", JSON.stringify(tx), { rows: tx.length, device });
}

export function sampleTransactions(now = Date.now()): MinTx[] {
  const out: MinTx[] = [];
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let day = 0; day < 365; day++) {
    const d = now - day * DAY_MS;
    const dom = new Date(d).getUTCDate();
    if (dom === 1) out.push({ d, a: -980, c: "housing" });
    // The salary lands every 30 days counted back from today, so any 90-day window holds exactly three of them and the sample answer does not flip with the date.
    if (day % 30 === 3) out.push({ d, a: 2850, c: "income" });
    if (dom === 5) out.push({ d, a: -74, c: "utilities" }, { d, a: -39.99, c: "utilities" });
    if (dom === 12) out.push({ d, a: -17.99, c: "subscriptions" }, { d, a: -11.99, c: "subscriptions" }, { d, a: -59, c: "subscriptions" });
    if (day % 3 === 0) out.push({ d, a: -Math.round((22 + rnd() * 48) * 100) / 100, c: "groceries" });
    if (day % 4 === 1) out.push({ d, a: -Math.round((9 + rnd() * 38) * 100) / 100, c: "eating_out" });
    if (day % 6 === 2) out.push({ d, a: -Math.round((4 + rnd() * 30) * 100) / 100, c: "transport" });
    if (day % 11 === 3) out.push({ d, a: -Math.round((15 + rnd() * 120) * 100) / 100, c: "shopping" });
    if (day % 61 === 7) out.push({ d, a: -Math.round((140 + rnd() * 320) * 100) / 100, c: "travel" });
  }
  return out;
}
export const addSampleTransactions = (subjectId: string, device = NO_DEVICE) => addConnection(ownerOfSubject(subjectId), "transactions_sample", "Sample bank history", "{}", { device });

/** Live sources are read as far back as the longest total an app can register: twelve months. */
const LIVE_DAYS = 366;

export async function transactionsFor(subjectId: string, device: string): Promise<MinTx[]> {
  const cons = await readConnections(ownerOfSubject(subjectId), "transactions_", device);
  if (!cons.length) throw new RelayError("no_source", 409, "This person has not shared any bank history");
  const since = Date.now() - LIVE_DAYS * DAY_MS;
  const out: MinTx[] = [];
  for (const c of cons) {
    if (c.kind === "transactions_sample") out.push(...sampleTransactions());
    else if (c.kind === "transactions_bank") out.push(...(await bankTransactions(JSON.parse(c.secret) as BankSecret, since)));
    else if (c.kind === "transactions_stripe") out.push(...(await stripeRevenue(c.secret, since)));
    else out.push(...(JSON.parse(c.secret) as MinTx[]));
  }
  return out;
}
