import { appUrl } from "./env";
import { RelayError, bad, denied } from "./errors";

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });

export function errorResponse(e: unknown): Response {
  if (e instanceof RelayError) return json({ error: { code: e.code, message: e.message, ...e.extra } }, e.status);
  console.error("[relay] unexpected error", e);
  return json({ error: { code: "internal_error", message: "Something went wrong on our side" } }, 500);
}

/** Wrap a route so every failure becomes a clean JSON error and nothing internal leaks. */
export function route<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try { return await fn(req, ctx); } catch (e) { return errorResponse(e); }
  };
}

/**
 * State-changing calls from the consent window and the receipts page must come from Relay's own pages.
 * Browsers always send Origin on such requests; a request without it (a script, a test) carries no browser cookies to abuse.
 */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(appUrl()).origin) throw denied("cross_origin", "This action must be taken on the Relay page itself");
}

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  return m ? m[1] : null;
}

export async function body(req: Request, maxBytes = 200_000): Promise<any> {
  const text = await req.text();
  if (text.length > maxBytes) throw bad("too_large", "The request body is too large");
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error();
    return v;
  } catch {
    throw bad("invalid_json", "The request body must be a JSON object");
  }
}
