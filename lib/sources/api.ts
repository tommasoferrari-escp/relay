import { RelayError } from "../errors";
import { assertPublicHttps, fetchText } from "../net";

/** A live source that did not answer, or answered with something Relay will not use. */
export const unavailable = (message: string) => new RelayError("source_unavailable", 502, message);

type Init = { method?: string; headers?: Record<string, string>; body?: string; maxBytes?: number; timeoutMs?: number };

/**
 * One call to a named provider. The address must be https on exactly that host, redirects are refused, and size and time are capped.
 * The body is returned parsed when it is JSON and as null otherwise; the caller decides what each status means.
 */
export async function callJson(host: string, url: string, init: Init, what: string): Promise<{ status: number; json: any; headers: Headers }> {
  const u = assertPublicHttps(url);
  if (u.hostname !== host || u.port) throw unavailable(`${what} pointed somewhere unexpected`);
  const res = await fetchText(u, { method: init.method, body: init.body, headers: { accept: "application/json", ...init.headers }, maxBytes: init.maxBytes ?? 2_000_000, timeoutMs: init.timeoutMs ?? 8000 }).catch((e) => {
    if (e instanceof RelayError) throw e;
    throw unavailable(`${what} could not be reached`);
  });
  let json: any = null;
  try { json = res.text ? JSON.parse(res.text) : null; } catch { /* not JSON: left as null */ }
  return { status: res.status, json, headers: res.headers };
}

export const form = (fields: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields).toString() });
export const jsonBody = (value: unknown, headers: Record<string, string> = {}) => ({ method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(value) });
