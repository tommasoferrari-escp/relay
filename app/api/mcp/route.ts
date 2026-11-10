import { ensureDemo } from "@/lib/demo";
import { appUrl } from "@/lib/env";
import { RelayError } from "@/lib/errors";
import { bearer, json } from "@/lib/http";
import { handleMcp } from "@/lib/mcp";

export async function POST(req: Request): Promise<Response> {
  let msg: any;
  try { msg = JSON.parse(await req.text()); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  if (Array.isArray(msg)) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batches are not supported" } }, 400);
  try {
    await ensureDemo();
    const out = await handleMcp(bearer(req), msg);
    return out === null ? new Response(null, { status: 202 }) : json(out);
  } catch (e) {
    if (e instanceof RelayError && e.status === 401)
      return json({ jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32001, message: e.message } }, 401, { "www-authenticate": `Bearer realm="relay", resource_metadata="${appUrl()}/.well-known/oauth-protected-resource"` });
    console.error("[relay] mcp error", e);
    return json({ jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32603, message: "Internal error" } }, 500);
  }
}
export const GET = () => new Response("Relay MCP endpoint. Send JSON-RPC over POST.", { status: 405, headers: { allow: "POST" } });
