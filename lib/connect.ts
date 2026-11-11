import { type Connection, NO_DEVICE, approveLink, deleteConnection, getApp, getLinkToken, getSubject, listConnections, listSubjectGrants, ownerOfSubject, revokeGrant, subjectFromReceipt } from "./apps";
import { appendEvent, listEvents, subjectChain, verifyChain } from "./audit";
import { CONTRACTS, type SourceKind } from "./contracts";
import { getBranding } from "./branding";
import { q } from "./db";
import { appUrl, googleConfig } from "./env";
import { bad, denied, notFound } from "./errors";
import { proposeFacts, sanitizeFacts } from "./ops/profile";
import { addFeed, addIcsUpload, addSampleCalendar } from "./sources/calendar";
import { addDocument, addSampleProfile, documentsFor } from "./sources/documents";
import { addBankCsv, addSampleTransactions } from "./sources/transactions";
import { isValidTz } from "./time";

const PREFIX: Record<Exclude<SourceKind, "company">, string> = { calendar: "calendar_", documents: "documents_", transactions: "transactions_" };
const publicCon = (c: Connection) => ({ id: c.id, kind: c.kind, label: c.label, added_at: new Date(c.created_at).toISOString() });
const tzOf = (v: unknown) => (typeof v === "string" && isValidTz(v) ? v : "Europe/Berlin");

/** Everything the consent screen shows. The wording comes straight from the contracts, so what people read is what is enforced. */
const mine = (cons: Connection[], device: string | null) => (device ? cons.filter((c) => c.meta?.device === device) : []);

export async function connectState(token: string, device: string | null) {
  const lt = await getLinkToken(token);
  const app = (await getApp(lt.app_id))!;
  const branding = await getBranding(app.id);
  // Only sources connected from this same browser are shown and usable. Whoever opens the link from elsewhere starts with none.
  const cons = mine(await listConnections(ownerOfSubject(lt.subject_id)), device);
  const needed = [...new Set(lt.operations.map((op) => CONTRACTS[op].source))].filter((s): s is Exclude<SourceKind, "company"> => s !== "company");
  return {
    app: { name: app.name, logo: branding.logo ?? null, hide_relay: !!branding.hide_relay },
    origin: lt.origin,
    return_url: lt.params.return_url ?? null,
    expires_at: new Date(lt.expires_at).toISOString(),
    operations: lt.operations.map((op) => {
      const c = CONTRACTS[op];
      return { operation: op, title: c.title, gets: c.consent.gets, never_sees: c.consent.never_sees, source: c.source, compute: c.compute };
    }),
    scope: {
      candidate_sets: (lt.params.candidate_sets ?? []).map((id) => ({ id, title: app.config.candidate_sets![id].title, options: app.config.candidate_sets![id].items.map((i) => i.label) })),
      aggregates: (lt.params.aggregates ?? []).map((id) => { const d = app.config.aggregates![id]; return { id, title: d.title, ranges: d.buckets }; }),
      profiles: (lt.params.profiles ?? []).map((id) => ({ id, title: app.config.profiles![id].title, attributes: app.config.profiles![id].attributes.map((a) => ({ key: a.key, label: a.label, options: a.options.map((o) => ({ id: o.id, label: o.label })) })) })),
    },
    needed: needed.map((kind) => ({ kind, connected: cons.filter((c) => c.kind.startsWith(PREFIX[kind])).map(publicCon) })),
    google_calendar: googleConfig().enabled,
  };
}

export async function addSource(token: string, b: any, device: string) {
  const lt = await getLinkToken(token);
  const all = await listConnections(ownerOfSubject(lt.subject_id));
  if (mine(all, device).length >= 12 || all.length >= 60) throw bad("too_many_sources", "Remove a source before adding another");
  const tz = tzOf(b.timezone);
  const text = typeof b.text === "string" ? b.text : "";
  const name = typeof b.name === "string" ? b.name : "";
  let con: Connection;
  switch (b.kind) {
    case "calendar_ics": con = await addIcsUpload(lt.subject_id, text, tz, name || "Calendar file", device); break;
    case "calendar_feed": con = await addFeed(lt.subject_id, String(b.url ?? ""), tz, device); break;
    case "calendar_sample": con = await addSampleCalendar(lt.subject_id, tz, device); break;
    case "document": con = await addDocument(lt.subject_id, name, text, device); break;
    case "documents_sample": con = await addSampleProfile(lt.subject_id, device); break;
    case "bank_csv": con = await addBankCsv(lt.subject_id, name, text, device); break;
    case "transactions_sample": con = await addSampleTransactions(lt.subject_id, device); break;
    default: throw bad("unknown_source", "That kind of source is not supported");
  }
  await appendEvent({ chain: subjectChain(lt.subject_id), type: "source.connected", app_id: lt.app_id, detail: { kind: con.kind, label: con.label } });
  return publicCon(con);
}

export async function removeSource(token: string, id: string, device: string | null) {
  const lt = await getLinkToken(token);
  const own = mine(await listConnections(ownerOfSubject(lt.subject_id)), device).some((c) => c.id === id);
  const gone = own ? await deleteConnection(ownerOfSubject(lt.subject_id), id) : [];
  if (!gone.length) throw notFound("source_not_found", "That source is not connected");
  await appendEvent({ chain: subjectChain(lt.subject_id), type: "source.removed", app_id: lt.app_id, detail: { id } });
}

/** Suggest profile facts for the person to review. Nothing here goes to the app. */
export async function proposeProfiles(token: string, device: string | null) {
  const lt = await getLinkToken(token);
  const app = (await getApp(lt.app_id))!;
  const ids = lt.params.profiles ?? [];
  if (!ids.length) return {};
  const docs = (await documentsFor(lt.subject_id, device ?? "")).map((d) => d.text).join("\n\n");
  const out: Record<string, { facts: Record<string, string | null>; engine: string }> = {};
  for (const id of ids) out[id] = await proposeFacts(app.config.profiles![id], docs);
  return out;
}

export async function approve(token: string, b: any, device: string | null) {
  const lt = await getLinkToken(token);
  const app = (await getApp(lt.app_id))!;
  const cons = mine(await listConnections(ownerOfSubject(lt.subject_id)), device);
  for (const op of lt.operations) {
    const src = CONTRACTS[op].source;
    if (src !== "company" && !cons.some((c) => c.kind.startsWith(PREFIX[src]))) throw bad("missing_source", "Connect a source first");
  }
  const facts: Record<string, Record<string, string>> = {};
  for (const id of lt.params.profiles ?? []) facts[id] = sanitizeFacts(app.config.profiles![id], b.facts?.[id]);
  const { grant, receipt_token } = await approveLink(token, { days: Number(b.days), facts: Object.keys(facts).length ? facts : undefined, timezone: tzOf(b.timezone), device: device ?? NO_DEVICE });
  return { grant_id: grant.id, expires_at: new Date(grant.expires_at).toISOString(), origin: lt.origin, return_url: lt.params.return_url ?? null, receipt_url: `${appUrl()}/r/${receipt_token}` };
}

export async function deny(token: string) {
  const lt = await getLinkToken(token);
  await q("update link_tokens set used_at = $1 where id = $2 and used_at is null", [Date.now(), lt.id]);
  await appendEvent({ chain: subjectChain(lt.subject_id), type: "grant.declined", app_id: lt.app_id, detail: { operations: lt.operations } });
  return { origin: lt.origin, return_url: lt.params.return_url ?? null };
}

// ---------- the person's own page ----------
async function subjectOr404(receiptToken: string) {
  const subject = await subjectFromReceipt(receiptToken);
  if (!subject) throw notFound("not_found", "This link is not valid");
  return subject;
}
export async function receiptState(receiptToken: string) {
  const subject = await subjectOr404(receiptToken);
  const app = (await getApp(subject.app_id))!;
  const branding = await getBranding(app.id);
  const now = Date.now();
  const [grants, cons, events, chain] = await Promise.all([listSubjectGrants(subject.id), listConnections(ownerOfSubject(subject.id)), listEvents(subjectChain(subject.id), 200), verifyChain(subjectChain(subject.id))]);
  return {
    app: { name: app.name, logo: branding.logo ?? null, hide_relay: !!branding.hide_relay },
    grants: grants.map((g) => ({ id: g.id, status: g.revoked_at ? "revoked" : g.expires_at <= now ? "expired" : "active", operations: g.operations.map((op) => CONTRACTS[op]?.title ?? op), created_at: g.created_at, expires_at: g.expires_at })),
    sources: cons.map(publicCon),
    events: events.map((e) => ({ id: e.id, seq: e.seq, ts: e.ts, type: e.type, operation: e.operation, title: e.operation ? CONTRACTS[e.operation]?.title ?? e.operation : null, detail: e.detail, hash: e.hash })),
    log: chain,
  };
}
export async function revokeFromReceipt(receiptToken: string, grantId: string) {
  const subject = await subjectOr404(receiptToken);
  const grant = (await listSubjectGrants(subject.id)).find((g) => g.id === grantId);
  if (!grant) throw notFound("grant_not_found", "No such approval");
  await revokeGrant(grant, "person");
}
export async function disconnectFromReceipt(receiptToken: string, connectionId: string) {
  const subject = await subjectOr404(receiptToken);
  const gone = await deleteConnection(ownerOfSubject(subject.id), connectionId);
  if (!gone.length) throw notFound("source_not_found", "That source is not connected");
  await appendEvent({ chain: subjectChain(subject.id), type: "source.removed", app_id: subject.app_id, detail: { id: connectionId, by: "person" } });
}
export { getSubject, denied };
