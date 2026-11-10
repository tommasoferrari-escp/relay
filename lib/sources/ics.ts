import { addDays, isValidTz, utcToWall, wallToUtc } from "../time";

/** A calendar entry reduced to timing only. Titles, attendees, locations and notes are dropped while parsing and never stored. */
export type MinEvent = {
  w: [number, number, number, number, number]; // local wall time of the first start: y, m, d, h, min
  tz: string;
  dur: number; // minutes
  allDay?: boolean;
  rr?: { freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"; interval: number; count?: number; until?: number; byday?: number[] };
  ex?: number[]; // excluded occurrence starts, UTC ms
};
export type Interval = [number, number];

const BYDAY: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const MAX_EVENTS = 5000;

function parseStamp(value: string, tzid: string | undefined, fallbackTz: string): { w: MinEvent["w"]; tz: string; allDay: boolean } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (m[4] === undefined) return { w: [y, mo, d, 0, 0], tz: fallbackTz, allDay: true };
  const [h, mi] = [+m[4], +m[5]];
  if (m[7]) return { w: [y, mo, d, h, mi], tz: "UTC", allDay: false };
  return { w: [y, mo, d, h, mi], tz: tzid && isValidTz(tzid) ? tzid : fallbackTz, allDay: false };
}
function parseDuration(v: string): number | null {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return null;
  return (+(m[1] ?? 0)) * 10080 + (+(m[2] ?? 0)) * 1440 + (+(m[3] ?? 0)) * 60 + +(m[4] ?? 0);
}
const startUtc = (w: MinEvent["w"], tz: string) => wallToUtc(w[0], w[1], w[2], w[3], w[4], tz);

/** Parse iCalendar text into timing-only events. Only DTSTART, DTEND, DURATION, RRULE, EXDATE, TRANSP and STATUS are read. */
export function parseIcs(text: string, defaultTz: string): MinEvent[] {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  let calTz = defaultTz;
  const out: MinEvent[] = [];
  let cur: Record<string, { params: Record<string, string>; value: string }[]> | null = null;
  let nested = 0;
  for (const line of lines) {
    if (line.startsWith("X-WR-TIMEZONE:")) { const tz = line.slice(14).trim(); if (isValidTz(tz)) calTz = tz; continue; }
    if (line === "BEGIN:VEVENT") { cur = {}; nested = 0; continue; }
    if (!cur) continue;
    if (line.startsWith("BEGIN:")) { nested++; continue; }
    if (line.startsWith("END:") && line !== "END:VEVENT") { nested = Math.max(0, nested - 1); continue; }
    if (line === "END:VEVENT") {
      const ev = build(cur, calTz);
      if (ev) out.push(ev);
      cur = null;
      if (out.length >= MAX_EVENTS) break;
      continue;
    }
    if (nested) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const [name, ...ps] = line.slice(0, idx).split(";");
    const key = name.toUpperCase();
    if (!["DTSTART", "DTEND", "DURATION", "RRULE", "EXDATE", "TRANSP", "STATUS"].includes(key)) continue; // everything else is discarded here
    const params: Record<string, string> = {};
    for (const p of ps) { const [k, v] = p.split("="); if (k && v) params[k.toUpperCase()] = v.replace(/^"|"$/g, ""); }
    (cur[key] ??= []).push({ params, value: line.slice(idx + 1) });
  }
  return out;
}

function build(f: Record<string, { params: Record<string, string>; value: string }[]>, calTz: string): MinEvent | null {
  if (f.STATUS?.[0]?.value.trim().toUpperCase() === "CANCELLED") return null;
  const transp = f.TRANSP?.[0]?.value.trim().toUpperCase();
  if (transp === "TRANSPARENT") return null;
  const ds = f.DTSTART?.[0];
  if (!ds) return null;
  const s = parseStamp(ds.value, ds.params.TZID, calTz);
  if (!s) return null;
  if (s.allDay && transp !== "OPAQUE") return null; // all-day entries block time only when marked busy
  let dur: number | null = null;
  const de = f.DTEND?.[0];
  if (de) {
    const e = parseStamp(de.value, de.params.TZID, calTz);
    if (e) dur = Math.round((startUtc(e.w, e.tz) - startUtc(s.w, s.tz)) / 60000);
  } else if (f.DURATION?.[0]) dur = parseDuration(f.DURATION[0].value);
  if (dur === null || dur <= 0) dur = s.allDay ? 1440 : 30;
  const ev: MinEvent = { w: s.w, tz: s.tz, dur: Math.min(dur, 31 * 1440) };
  if (s.allDay) ev.allDay = true;
  const rule = f.RRULE?.[0]?.value;
  if (rule) {
    const kv: Record<string, string> = {};
    for (const part of rule.split(";")) { const [k, v] = part.split("="); if (k && v) kv[k.toUpperCase()] = v; }
    const freq = kv.FREQ as NonNullable<MinEvent["rr"]>["freq"];
    if (["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) {
      ev.rr = { freq, interval: Math.max(1, parseInt(kv.INTERVAL ?? "1", 10) || 1) };
      if (kv.COUNT) ev.rr.count = Math.min(parseInt(kv.COUNT, 10) || 1, 2000);
      if (kv.UNTIL) { const u = parseStamp(kv.UNTIL, undefined, s.tz); if (u) ev.rr.until = startUtc(u.w, u.tz) + (u.allDay ? 86_399_000 : 0); }
      if (kv.BYDAY && freq === "WEEKLY") {
        const days = kv.BYDAY.split(",").map((d) => BYDAY[d.replace(/^[+-]?\d+/, "").toUpperCase()]).filter((d) => d !== undefined);
        if (days.length) ev.rr.byday = [...new Set(days)].sort();
      }
    }
  }
  const ex: number[] = [];
  for (const x of f.EXDATE ?? []) for (const v of x.value.split(",")) { const p = parseStamp(v, x.params.TZID, s.tz); if (p) ex.push(startUtc(p.w, p.tz)); }
  if (ex.length) ev.ex = ex.slice(0, 500);
  return ev;
}

/** Expand events into busy intervals that overlap [from, to). */
export function busyIntervals(events: MinEvent[], from: number, to: number): Interval[] {
  const out: Interval[] = [];
  const push = (s: number, durMin: number, ex?: number[]) => {
    const e = s + durMin * 60000;
    if (e > from && s < to && !ex?.includes(s)) out.push([s, e]);
  };
  for (const ev of events) {
    const [y, m, d, h, mi] = ev.w;
    if (!ev.rr) { push(startUtc(ev.w, ev.tz), ev.dur, ev.ex); continue; }
    const { freq, interval, count, until, byday } = ev.rr;
    const at = (day: { y: number; m: number; d: number }) => wallToUtc(day.y, day.m, day.d, h, mi, ev.tz);
    let produced = 0;
    const emit = (day: { y: number; m: number; d: number }): boolean => {
      const s = at(day);
      if (until !== undefined && s > until) return false;
      if (count !== undefined && produced >= count) return false;
      produced++;
      push(s, ev.dur, ev.ex);
      return s < to;
    };
    const first = startUtc(ev.w, ev.tz);
    if (freq === "DAILY" || (freq === "WEEKLY" && !byday)) {
      const stepDays = freq === "DAILY" ? interval : 7 * interval;
      // Without a COUNT we can jump close to the window instead of walking from the first occurrence.
      let k = count === undefined ? Math.max(0, Math.floor((from - first) / (stepDays * 86_400_000)) - 1) : 0;
      for (let guard = 0; guard < 4000; guard++, k++) if (!emit(addDays(y, m, d, k * stepDays))) break;
    } else if (freq === "WEEKLY" && byday) {
      // Weeks run Monday to Sunday (the iCalendar default). "Every second week" counts calendar weeks from the week of the first start.
      const baseDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const monday = addDays(y, m, d, -((baseDow + 6) % 7));
      const offsets = byday.map((dow) => (dow + 6) % 7).sort((a, b) => a - b);
      const startKey = Date.UTC(y, m - 1, d);
      let k = count === undefined ? Math.max(0, Math.floor((from - first) / (7 * interval * 86_400_000)) - 1) : 0;
      outer: for (let guard = 0; guard < 4000; guard++, k++) {
        for (const off of offsets) {
          const day = addDays(monday.y, monday.m, monday.d, k * 7 * interval + off);
          if (Date.UTC(day.y, day.m - 1, day.d) < startKey) continue; // days of the first week that fall before the first start
          if (!emit(day)) break outer;
        }
      }
    } else {
      for (let k = 0; k < 600; k++) {
        const t = freq === "MONTHLY" ? new Date(Date.UTC(y, m - 1 + k * interval, 1)) : new Date(Date.UTC(y + k * interval, m - 1, 1));
        const dim = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
        if (d > dim) continue;
        if (!emit({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d })) break;
      }
    }
  }
  return mergeIntervals(out);
}

export function mergeIntervals(list: Interval[]): Interval[] {
  const s = [...list].sort((a, b) => a[0] - b[0]);
  const out: Interval[] = [];
  for (const iv of s) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else out.push([iv[0], iv[1]]);
  }
  return out;
}
