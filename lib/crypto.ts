import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { masterKey } from "./env";

export const sha256 = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
export const hmac = (label: string, s: string) => createHmac("sha256", masterKey()).update(label).update("\0").update(s).digest("hex");
export const newId = (prefix: string) => `${prefix}_${randomBytes(12).toString("base64url")}`;
export const newSecret = (prefix: string) => `${prefix}_${randomBytes(32).toString("base64url")}`;

/** Stable JSON: keys sorted, so the same value always hashes the same. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}

export type Sealed = { v: 1; wk: string; wiv: string; wtag: string; iv: string; ct: string; tag: string };

/** Envelope encryption: a fresh data key per record, wrapped by the master key. `aad` binds the record to its owner. */
export function seal(plain: string, aad: string): Sealed {
  const dk = randomBytes(32);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", dk, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  const wiv = randomBytes(12);
  const w = createCipheriv("aes-256-gcm", masterKey(), wiv);
  w.setAAD(Buffer.from(aad));
  const wk = Buffer.concat([w.update(dk), w.final()]);
  return { v: 1, wk: wk.toString("base64"), wiv: wiv.toString("base64"), wtag: w.getAuthTag().toString("base64"), iv: iv.toString("base64"), ct: ct.toString("base64"), tag: c.getAuthTag().toString("base64") };
}

export function open(s: Sealed, aad: string): string {
  const w = createDecipheriv("aes-256-gcm", masterKey(), Buffer.from(s.wiv, "base64"));
  w.setAAD(Buffer.from(aad));
  w.setAuthTag(Buffer.from(s.wtag, "base64"));
  const dk = Buffer.concat([w.update(Buffer.from(s.wk, "base64")), w.final()]);
  const d = createDecipheriv("aes-256-gcm", dk, Buffer.from(s.iv, "base64"));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(s.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(s.ct, "base64")), d.final()]).toString("utf8");
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${scryptSync(pw, salt, 32).toString("base64")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const a = scryptSync(pw, Buffer.from(salt, "base64"), 32);
  const b = Buffer.from(hash, "base64");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(sha256(a)), y = Buffer.from(sha256(b));
  return timingSafeEqual(x, y);
}
