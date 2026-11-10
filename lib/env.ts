import { createHash } from "node:crypto";

const isProd = process.env.NODE_ENV === "production" && process.env.RELAY_DB !== "memory";

export function appUrl(): string {
  const explicit = process.env.APP_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3210";
}

/** 32-byte master key. In development a fixed, clearly non-secret key is derived so the app runs out of the box. */
export function masterKey(): Buffer {
  const hex = process.env.RELAY_MASTER_KEY;
  if (hex && /^[0-9a-fA-F]{64}$/.test(hex)) return Buffer.from(hex, "hex");
  if (isProd) throw new Error("RELAY_MASTER_KEY must be set to 64 hex characters in production");
  return createHash("sha256").update("relay-development-key-not-secret").digest();
}

export function signupCode(): string | null {
  return process.env.SIGNUP_CODE || (isProd ? null : "relay-dev");
}

export const llmConfig = () => ({
  enabled: process.env.RELAY_LLM !== "off" && !!process.env.ANTHROPIC_API_KEY,
  apiKey: process.env.ANTHROPIC_API_KEY || "",
  model: process.env.RELAY_MODEL || "claude-haiku-5-5",
  baseUrl: (process.env.RELAY_LLM_BASE_URL || "https://api.anthropic.com").replace(/\/+$/, ""),
});

export const googleConfig = () => ({
  enabled: !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET,
  clientId: process.env.GOOGLE_CLIENT_ID || "",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
});

export const DAY_MS = 86_400_000;

/** True only inside the automated test run. Nothing in a real deployment can switch test shortcuts on. */
export const isTest = (): boolean => process.env.RELAY_DB === "memory" && !!process.env.VITEST;

/**
 * The Postgres connection string for hosted deployments. Database add-ons name it differently (DATABASE_URL, POSTGRES_URL,
 * or with a custom prefix), so the pooled variant is looked up by pattern. Parameters the driver does not understand are removed.
 */
export function databaseUrl(): string {
  if (process.env.RELAY_DB === "memory") return "";
  const env = process.env;
  const key = ["DATABASE_URL", "POSTGRES_URL"].find((k) => env[k]) ??
    Object.keys(env).find((k) => /(DATABASE|POSTGRES)_URL$/.test(k) && !/UNPOOLED|NON_POOLING|PRISMA|NO_SSL/.test(k) && env[k]);
  const raw = key ? env[key]! : "";
  if (!raw) return "";
  try {
    const u = new URL(raw);
    u.searchParams.delete("channel_binding");
    u.searchParams.delete("supa");
    u.searchParams.delete("pgbouncer");
    return u.toString();
  } catch { return raw; }
}
