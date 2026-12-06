import { ensureDemo } from "@/lib/demo";
import { RelayError } from "@/lib/errors";
import { bearer, json } from "@/lib/http";
import { handleMcp } from "@/lib/mcp";

/** One MCP message over HTTP. With `agent`, the request came in on that agent's own address and the token must be that agent's. */
export async function mcpPost(req: Request, agent?: string): Promise<Response> {
  let msg: any;
  try { msg = JSON.parse(await req.text()); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  if (Array.isArray(msg)) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batches are not supported" } }, 400);
  try {
    await ensureDemo();
    const out = await handleMcp(bearer(req), msg, agent);
    return out === null ? new Response(null, { status: 202 }) : json(out);
  } catch (e) {
    if (e instanceof RelayError && e.status === 401)
      return json({ jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32001, message: e.message } }, 401, { "www-authenticate": 'Bearer realm="relay"' });
    console.error("[relay] mcp error", e);
    return json({ jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32603, message: "Internal error" } }, 500);
  }
}
export const mcpGet = () => new Response("Relay MCP endpoint. Send JSON-RPC over POST.", { status: 405, headers: { allow: "POST" } });
