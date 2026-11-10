import { demoKey, ensureDemo } from "./demo";
import { appUrl } from "./env";

export class RelayApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

/**
 * How the built-in demo apps talk to Relay: over the same public HTTP API any customer uses, with the demo app's own API key.
 * Nothing in the demos reaches into Relay's internals.
 */
export async function relayApi<T = any>(appId: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  await ensureDemo();
  const res = await fetch(`${appUrl()}/api/v1${path}`, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: { authorization: `Bearer ${demoKey(appId)}`, ...(init.body ? { "content-type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new RelayApiError(j?.error?.code ?? "error", j?.error?.message ?? "Request failed", res.status);
  return j as T;
}
