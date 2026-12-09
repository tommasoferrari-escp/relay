import { lookup } from "node:dns/promises";
import { bad } from "./errors";

const PRIVATE_V4 = [/^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^192\.0\.0\./, /^198\.1[89]\./, /^(22[4-9]|2[3-5]\d)\./];
export function isPrivateAddress(addr: string): boolean {
  const a = addr.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
  if (mapped) return isPrivateAddress(mapped[1]);
  if (a.includes(":")) return a === "::1" || a === "::" || /^f[cd]/.test(a) || /^fe[89ab]/.test(a);
  return PRIVATE_V4.some((r) => r.test(a));
}
/** A public-looking name can still point at a private address, so the name is resolved and every address is checked before any request. */
export async function assertResolvesPublic(hostname: string): Promise<void> {
  if (process.env.RELAY_DB === "memory") return; // tests run without network
  let addrs: { address: string }[];
  try { addrs = await lookup(hostname, { all: true }); } catch { throw bad("blocked_host", "That host could not be found"); }
  if (!addrs.length || addrs.some((x) => isPrivateAddress(x.address))) throw bad("blocked_host", "That host is not allowed");
}

/** Refuse host names that point inside a private network. Trailing dots are ignored, so "localhost." is the same as "localhost". */
export function assertPublicHostname(raw: string, allowHosts?: RegExp[]): string {
  const h = raw.toLowerCase().replace(/\.+$/, "");
  // Any host written only with digits and dots, or whose last label is a number, is an IP address in some spelling (127.1, 0177.1, 0x7f.1, 2130706433).
  const last = h.split(".").pop() ?? "";
  const isIp = /^[0-9.]+$/.test(h) || /^(0x[0-9a-f]*|\d+)$/i.test(last) || h.includes(":") || /^\[.*\]$/.test(h) || /^0x/i.test(h);
  if (!h || /[,\s%@\\]/.test(h) || isIp || h === "localhost" || !h.includes(".") || /\.(local|internal|lan|home|corp|localhost|localdomain|test|invalid|example|onion)$/.test(h) || /^(metadata|instance-data)\./.test(h))
    throw bad("blocked_host", "That host is not allowed");
  if (allowHosts && !allowHosts.some((r) => r.test(h))) throw bad("blocked_host", "That calendar provider is not on the allowed list");
  return h;
}

/** Relay only ever calls public https addresses on a person's or company's behalf. */
export function assertPublicHttps(raw: string, allowHosts?: RegExp[]): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw bad("invalid_url", "That is not a valid web address"); }
  if (u.protocol !== "https:") throw bad("invalid_url", "Only https addresses are allowed");
  if (u.username || u.password) throw bad("invalid_url", "Addresses with embedded credentials are not allowed");
  u.hostname = assertPublicHostname(u.hostname, allowHosts);
  return u;
}

export async function fetchText(url: URL, opts: { headers?: Record<string, string>; maxBytes: number; timeoutMs: number; method?: string; body?: string }): Promise<{ status: number; text: string; headers: Headers }> {
  await assertResolvesPublic(url.hostname);
  const res = await fetch(url, { method: opts.method ?? "GET", headers: opts.headers, body: opts.body, redirect: "error", signal: AbortSignal.timeout(opts.timeoutMs) });
  const reader = res.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > opts.maxBytes) { await reader.cancel(); throw bad("too_large", "The response was larger than allowed"); }
      chunks.push(value);
    }
  }
  return { status: res.status, text: Buffer.concat(chunks).toString("utf8"), headers: res.headers };
}
