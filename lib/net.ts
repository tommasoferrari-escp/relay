import { bad } from "./errors";

/** Refuse addresses that point inside a private network. Relay only ever calls public hosts on a person's or company's behalf. */
export function assertPublicHttps(raw: string, allowHosts?: RegExp[]): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw bad("invalid_url", "That is not a valid web address"); }
  if (u.protocol !== "https:") throw bad("invalid_url", "Only https addresses are allowed");
  if (u.username || u.password) throw bad("invalid_url", "Addresses with embedded credentials are not allowed");
  const h = u.hostname.toLowerCase();
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":") || /^\[.*\]$/.test(h) || /^\d+$/.test(h) || /^0x/i.test(h);
  if (isIp || h === "localhost" || !h.includes(".") || /\.(local|internal|lan|home|corp|localhost|test|invalid)$/.test(h) || /^(metadata|instance-data)\./.test(h))
    throw bad("blocked_host", "That host is not allowed");
  if (allowHosts && !allowHosts.some((r) => r.test(h))) throw bad("blocked_host", "That calendar provider is not on the allowed list");
  return u;
}

export async function fetchText(url: URL, opts: { headers?: Record<string, string>; maxBytes: number; timeoutMs: number; method?: string; body?: string }): Promise<{ status: number; text: string }> {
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
  return { status: res.status, text: Buffer.concat(chunks).toString("utf8") };
}
