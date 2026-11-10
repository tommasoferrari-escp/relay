import { NO_DEVICE } from "../apps";
import { CONTRACTS, log2, subsetsUpTo } from "../contracts";
import { DAY_MS } from "../env";
import { bad } from "../errors";
import { busyFor } from "../sources/calendar";
import { addDays, isValidTz, parseYmd, utcToWall, wallToUtc, ymd } from "../time";
import type { OpDef } from "./types";

type In = { date_from: string; window_days: number; slot_minutes: number; days: "weekdays" | "all"; timezone: string };
const GRID = 30, DAY_START = 8 * 60, DAY_END = 20 * 60, MAX = 3;
const perDay = (slot: number) => Math.floor((DAY_END - DAY_START - slot) / GRID) + 1;

export const findSlots: OpDef<In> = {
  normalize(ctx, input) {
    const timezone = input.timezone ?? ctx.grant.params.timezone ?? "Europe/Berlin";
    if (!isValidTz(timezone)) throw bad("invalid_timezone", "timezone is not a known time zone");
    const day = parseYmd(input.date_from);
    if (!day) throw bad("invalid_date", "date_from must be a real date, YYYY-MM-DD");
    const today = utcToWall(ctx.now, timezone);
    const first = ymd(today), last = ymd(addDays(today.y, today.m, today.d, 60));
    if (input.date_from < first || input.date_from > last) throw bad("window_out_of_range", `date_from must be between ${first} and ${last}`);
    return { date_from: input.date_from, window_days: input.window_days, slot_minutes: input.slot_minutes, days: input.days ?? "weekdays", timezone };
  },
  bits(_ctx, i) {
    const b = log2(subsetsUpTo(i.window_days * perDay(i.slot_minutes), MAX));
    return Math.min(CONTRACTS.find_slots.disclosure.max_bits_per_call, Math.ceil(b * 100) / 100);
  },
  async run(ctx, i) {
    const d0 = parseYmd(i.date_from)!;
    const from = wallToUtc(d0.y, d0.m, d0.d, 0, 0, i.timezone);
    const to = from + i.window_days * DAY_MS + 2 * 3600_000;
    const { busy, sources } = await busyFor(ctx.grant.subject_id!, from, to, i.timezone, ctx.grant.params.device ?? NO_DEVICE);
    const earliest = ctx.now + 2 * 3600_000; // never offer a slot that starts within two hours
    const isFree = (s: number, e: number) => !busy.some(([bs, be]) => bs < e && be > s);
    const picked: [number, number][] = [];
    const spare: [number, number][] = [];
    for (let n = 0; n < i.window_days; n++) {
      const day = addDays(d0.y, d0.m, d0.d, n);
      const dow = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay();
      if (i.days === "weekdays" && (dow === 0 || dow === 6)) continue;
      let firstOfDay = true;
      for (let min = DAY_START; min + i.slot_minutes <= DAY_END; min += GRID) {
        const s = wallToUtc(day.y, day.m, day.d, Math.floor(min / 60), min % 60, i.timezone);
        const e = s + i.slot_minutes * 60000;
        if (s < earliest || !isFree(s, e)) continue;
        if (firstOfDay) { picked.push([s, e]); firstOfDay = false; min += (Math.ceil(i.slot_minutes / GRID) - 1) * GRID; } // stay on the grid
        else if (spare.length < MAX && !spare.some(([ps, pe]) => ps < e && pe > s) && !picked.some(([ps, pe]) => ps < e && pe > s)) spare.push([s, e]);
      }
      if (picked.length >= MAX) break;
    }
    const slots = [...picked, ...spare].slice(0, MAX).sort((a, b) => a[0] - b[0]).map(([s, e]) => ({ start: new Date(s).toISOString(), end: new Date(e).toISOString() }));
    return { output: { slots }, meta: { engine: "rules", sources, busy_blocks_read: busy.length } };
  },
  release(_ctx, i, out) {
    for (const s of out.slots as { start: string; end: string }[]) {
      const w = utcToWall(Date.parse(s.start), i.timezone);
      if ((w.h * 60 + w.mi) % GRID !== 0 || Date.parse(s.end) - Date.parse(s.start) !== i.slot_minutes * 60000) return "slot is off the grid";
    }
    return null;
  },
};
