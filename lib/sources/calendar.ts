import { NO_DEVICE, addConnection, ownerOfSubject, readConnections, replaceSecret } from "../apps";
import { googleConfig } from "../env";
import { RelayError, bad } from "../errors";
import { assertPublicHttps, fetchText } from "../net";
import { addDays, utcToWall, wallToUtc } from "../time";
import { type Interval, type MinEvent, busyIntervals, mergeIntervals, parseIcs } from "./ics";
import { microsoftBusy } from "./microsoft";

/** Calendar providers whose private feed addresses Relay will fetch. */
export const FEED_HOSTS = [/^calendar\.google\.com$/, /^outlook\.office365\.com$/, /^outlook\.live\.com$/, /(^|\.)icloud\.com$/, /^calendar\.proton\.me$/, /(^|\.)fastmail\.com$/, /^api\.cal\.com$/, /(^|\.)zoho\.(com|eu)$/];

export async function addIcsUpload(subjectId: string, text: string, tz: string, label = "Calendar file", device = NO_DEVICE) {
  if (text.length > 4_000_000) throw bad("too_large", "Calendar files up to 4 MB are supported");
  if (!/BEGIN:VCALENDAR/i.test(text)) throw bad("not_a_calendar", "That file is not a calendar (.ics) file");
  const events = parseIcs(text, tz);
  return addConnection(ownerOfSubject(subjectId), "calendar_ics", label, JSON.stringify(events), { events: events.length, device });
}

export async function fetchFeed(url: string, tz: string): Promise<MinEvent[]> {
  const u = assertPublicHttps(url.replace(/^webcal:/i, "https:"), FEED_HOSTS);
  const res = await fetchText(u, { maxBytes: 5_000_000, timeoutMs: 8000, headers: { accept: "text/calendar" } }).catch((e) => {
    if (e instanceof RelayError) throw e;
    throw bad("feed_unreachable", "The calendar address could not be read");
  });
  if (res.status !== 200 || !/BEGIN:VCALENDAR/i.test(res.text)) throw bad("feed_unreachable", "That address did not return a calendar");
  return parseIcs(res.text, tz);
}
export async function addFeed(subjectId: string, url: string, tz: string, device = NO_DEVICE) {
  const events = await fetchFeed(url, tz); // validates before storing
  const host = new URL(url.replace(/^webcal:/i, "https:")).hostname;
  return addConnection(ownerOfSubject(subjectId), "calendar_feed", `Live calendar (${host})`, url.replace(/^webcal:/i, "https:"), { events: events.length, host, device });
}

/** Deterministic sample calendar so the product can be tried without connecting anything real. */
export function sampleEvents(tz: string, now = Date.now()): MinEvent[] {
  const today = utcToWall(now, tz);
  const start = addDays(today.y, today.m, today.d, -7);
  const mk = (h: number, mi: number, dur: number, byday: number[]): MinEvent => ({ w: [start.y, start.m, start.d, h, mi], tz, dur, rr: { freq: "WEEKLY", interval: 1, byday } });
  const ev: MinEvent[] = [
    mk(9, 0, 60, [1, 2, 3, 4, 5]), mk(11, 0, 90, [1, 3]), mk(13, 0, 60, [1, 2, 3, 4, 5]), mk(14, 30, 120, [2, 4]),
    mk(16, 0, 60, [1, 5]), mk(18, 0, 90, [2, 3]), mk(10, 0, 180, [6]),
  ];
  for (const [off, h, dur] of [[1, 15, 90], [2, 8, 60], [3, 17, 120], [5, 10, 240], [8, 9, 480]] as const) {
    const d = addDays(today.y, today.m, today.d, off);
    ev.push({ w: [d.y, d.m, d.d, h, 0], tz, dur });
  }
  return ev;
}
export const addSampleCalendar = (subjectId: string, tz: string, device = NO_DEVICE) => addConnection(ownerOfSubject(subjectId), "calendar_sample", "Sample calendar", JSON.stringify({ tz }), { device });

// ---------- Google Calendar, free/busy scope only ----------
export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.freebusy";
export async function googleExchange(code: string, redirectUri: string): Promise<string> {
  const g = googleConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }) });
  const j = (await res.json()) as { refresh_token?: string };
  if (!res.ok || !j.refresh_token) throw bad("google_failed", "Google did not return access. Try connecting again.");
  return j.refresh_token;
}
async function googleBusy(refreshToken: string, from: number, to: number): Promise<Interval[]> {
  const g = googleConfig();
  if (!g.enabled) throw bad("google_not_configured", "Google Calendar is not configured on this deployment");
  const tok = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ refresh_token: refreshToken, client_id: g.clientId, client_secret: g.clientSecret, grant_type: "refresh_token" }), signal: AbortSignal.timeout(8000) });
  const tj = (await tok.json()) as { access_token?: string };
  if (!tok.ok || !tj.access_token) throw bad("source_unavailable", "Google Calendar access has expired. Connect it again.");
  const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", { method: "POST", headers: { authorization: `Bearer ${tj.access_token}`, "content-type": "application/json" }, body: JSON.stringify({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: [{ id: "primary" }] }), signal: AbortSignal.timeout(8000) });
  const j = (await res.json()) as { calendars?: Record<string, { busy?: { start: string; end: string }[] }> };
  if (!res.ok) throw bad("source_unavailable", "Google Calendar could not be read");
  return (j.calendars?.primary?.busy ?? []).map((b) => [Date.parse(b.start), Date.parse(b.end)] as Interval);
}

/** Busy intervals for a person across every calendar they connected. Nothing but start and end times exists at this point. */
export async function busyFor(subjectId: string, from: number, to: number, tz: string, device: string): Promise<{ busy: Interval[]; sources: string[] }> {
  const cons = await readConnections(ownerOfSubject(subjectId), "calendar_", device);
  if (!cons.length) throw new RelayError("no_source", 409, "This person has not connected a calendar");
  const all: Interval[] = [];
  for (const c of cons) {
    if (c.kind === "calendar_ics") all.push(...busyIntervals(JSON.parse(c.secret) as MinEvent[], from, to));
    else if (c.kind === "calendar_feed") all.push(...busyIntervals(await fetchFeed(c.secret, tz), from, to));
    else if (c.kind === "calendar_sample") all.push(...busyIntervals(sampleEvents((JSON.parse(c.secret) as { tz: string }).tz || tz), from, to));
    else if (c.kind === "calendar_google") all.push(...(await googleBusy(c.secret, from, to)));
    else if (c.kind === "calendar_microsoft") all.push(...(await microsoftBusy(c.secret, from, to, (next) => replaceSecret(c.owner, c.id, next))));
  }
  return { busy: mergeIntervals(all), sources: cons.map((c) => c.kind) };
}
export { wallToUtc };
