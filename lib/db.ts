import { SCHEMA } from "./schema";

type Driver = { query: (text: string, params: unknown[]) => Promise<any[]>; close: () => Promise<void> };
const g = globalThis as unknown as { __relayDb?: Promise<Driver> };

async function connect(): Promise<Driver> {
  const url = process.env.RELAY_DB === "memory" ? "" : process.env.DATABASE_URL;
  let d: Driver;
  if (url) {
    const postgres = (await import("postgres")).default;
    const sql = postgres(url, { prepare: false, max: 4, idle_timeout: 20, connect_timeout: 15, onnotice: () => {} });
    d = { query: async (t, p) => Array.from(await sql.unsafe(t, p as any[])), close: () => sql.end() };
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL is required on hosted deployments");
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.RELAY_DB === "memory" ? undefined : process.env.RELAY_DATA_DIR || ".relay-data";
    const db = dir ? new PGlite(dir) : new PGlite();
    d = { query: async (t, p) => (await db.query(t, p as any[])).rows as any[], close: () => db.close() };
  }
  for (const stmt of SCHEMA) await d.query(stmt, []);
  return d;
}

export function db(): Promise<Driver> {
  return (g.__relayDb ??= connect().catch((e) => {
    g.__relayDb = undefined;
    throw e;
  }));
}

/** Run one parameterised statement and return its rows. */
export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await (await db()).query(text, params)) as T[];
}

export async function one<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  return (await q<T>(text, params))[0] ?? null;
}

export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "23505";

/** Tests only: drop the in-memory database so each file starts clean. */
export async function resetDb(): Promise<void> {
  if (process.env.RELAY_DB !== "memory") throw new Error("resetDb is only available for the in-memory test database");
  const cur = g.__relayDb;
  g.__relayDb = undefined;
  if (cur) await (await cur).close().catch(() => {});
}
