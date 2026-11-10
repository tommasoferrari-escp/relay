import { q } from "./db";
import { isTest } from "./env";
import { limited } from "./errors";

/** The caller's network address as the platform reports it. Used only as a rate-limit key, never stored elsewhere. */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  const ip = fwd.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  return ip.slice(0, 64);
}

/**
 * Count one event against a fixed time window and return how many there have been, this one included.
 * Counters live in the database, so the limit holds across server instances.
 */
export async function hit(key: string, windowMs: number): Promise<number> {
  const win = Math.floor(Date.now() / windowMs) * windowMs;
  const rows = await q<{ n: number }>("insert into rate_counters (key, win, n) values ($1,$2,1) on conflict (key, win) do update set n = rate_counters.n + 1 returning n", [key.slice(0, 200), win]);
  if (Math.random() < 0.01) await q("delete from rate_counters where win < $1", [Date.now() - 2 * 86_400_000]).catch(() => {});
  return rows[0]?.n ?? 1;
}

/** Refuse with 429 once `max` events have happened in the current window. */
export async function limit(key: string, max: number, windowMs: number, message = "Too many requests. Try again later."): Promise<void> {
  if (isTest() && process.env.RELAY_RATE_LIMIT_TEST !== "1") return; // tests switch limits on explicitly
  if ((await hit(key, windowMs)) > max) throw limited("rate_limited", message);
}

export const MINUTE = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
