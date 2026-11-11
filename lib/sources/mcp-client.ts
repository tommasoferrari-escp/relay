import { RelayError, bad } from "../errors";
import { assertPublicHttps, fetchText } from "../net";
import { unavailable } from "./api";

/**
 * A company's MCP server as a data source. Relay is the client: it calls one registered tool with the check's parameters and
 * reads the record that comes back. The agent that asked never talks to that server and never sees the record.
 *
 * The protocol changed shape in its 2026-07-28 revision: no opening handshake and no session, every request describes itself.
 * Older servers still expect the handshake. Relay asks the new way first and falls back to the old one.
 */
export type McpSecret = { type: "mcp"; url: string; header_name?: string; header_value?: string };
const MODERN = "2026-07-28";
const LEGACY = "2025-06-18";
const CLIENT = { name: "relay", version: "0.1.0" };
const META = { "io.modelcontextprotocol/protocolVersion": MODERN, "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": CLIENT };
type Reply = { status: number; text: string; headers: Headers };

async function post(secret: McpSecret, message: unknown, extra: Record<string, string> = {}): Promise<Reply> {
  const url = assertPublicHttps(secret.url);
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream", ...(secret.header_name ? { [secret.header_name]: secret.header_value ?? "" } : {}), ...extra };
  return fetchText(url, { method: "POST", headers, body: JSON.stringify(message), maxBytes: 1_000_000, timeoutMs: 8000 }).catch((e) => {
    if (e instanceof RelayError && e.code !== "too_large") throw e;
    throw unavailable("The MCP server could not be reached");
  });
}

/** A server may answer with plain JSON or with an event stream that carries the JSON. Either way, the message with our id is taken. */
function message(reply: Reply, id: number): any {
  const text = reply.text.trim();
  const raw = text.startsWith("{") || text.startsWith("[") ? [text] : text.split(/\r?\n\r?\n/).map((ev) => ev.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n")).filter(Boolean);
  const all = raw.flatMap((r) => { try { return [JSON.parse(r)].flat(); } catch { return []; } });
  return all.find((x) => x && typeof x === "object" && x.id === id) ?? null;
}
const refused = (reply: Reply) => reply.status === 401 || reply.status === 403;
function result(reply: Reply, id: number): any {
  if (refused(reply)) throw unavailable("The MCP server refused the connector's credentials");
  const m = message(reply, id);
  if (m?.error?.code === -32602) throw bad("connector_mismatch", "The MCP server does not know that tool or its parameters");
  if (reply.status !== 200 || !m || m.error || !m.result || typeof m.result !== "object") throw unavailable("The MCP server did not answer the call");
  return m.result;
}

/** The opening exchange older servers expect. Returns the headers later calls must carry. */
async function handshake(secret: McpSecret): Promise<Record<string, string>> {
  const reply = await post(secret, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: LEGACY, capabilities: {}, clientInfo: CLIENT } });
  const init = result(reply, 1);
  const session = reply.headers.get("mcp-session-id") ?? "";
  const version = typeof init.protocolVersion === "string" && /^\d{4}-\d{2}-\d{2}$/.test(init.protocolVersion) ? init.protocolVersion : LEGACY;
  const carry: Record<string, string> = { "mcp-protocol-version": version, ...(/^[\x21-\x7e]{1,200}$/.test(session) ? { "mcp-session-id": session } : {}) };
  await post(secret, { jsonrpc: "2.0", method: "notifications/initialized" }, carry);
  return carry;
}

async function rpc(secret: McpSecret, method: string, params: Record<string, unknown>, name?: string): Promise<any> {
  const reply = await post(secret, { jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: META } }, { "mcp-protocol-version": MODERN, "mcp-method": method, ...(name ? { "mcp-name": name } : {}) });
  if (refused(reply)) throw unavailable("The MCP server refused the connector's credentials");
  const m = message(reply, 1);
  if (reply.status === 200 && m?.result && typeof m.result === "object") return m.result;
  if (m?.error?.code === -32602) throw bad("connector_mismatch", "The MCP server does not know that tool or its parameters");
  // Anything else is read as "this server speaks the older protocol".
  return result(await post(secret, { jsonrpc: "2.0", id: 2, method, params }, await handshake(secret)), 2);
}

/** Tried once when the connector is added: the server must answer and list at least one tool. */
export async function mcpProbe(secret: McpSecret): Promise<void> {
  const res = await rpc(secret, "tools/list", {});
  if (!Array.isArray(res.tools) || !res.tools.length) throw bad("invalid_connector", "That server answered but offers no tools");
}

/**
 * Call one tool and read one record from its answer: the structured result when there is one, otherwise the first text block
 * read as JSON. A tool that reports an error means "no record". Text that is not JSON is never guessed at.
 */
export async function mcpRecord(secret: McpSecret, tool: string, args: Record<string, string>): Promise<Record<string, unknown> | null> {
  const res = await rpc(secret, "tools/call", { name: tool, arguments: args }, tool);
  if (typeof res.resultType === "string" && res.resultType !== "complete") throw unavailable("The tool asked for more input, which Relay does not give");
  if (res.isError === true) return null;
  let v: unknown = res.structuredContent;
  if (v === undefined || v === null) {
    const text = Array.isArray(res.content) ? res.content.find((c: any) => c?.type === "text" && typeof c.text === "string")?.text : undefined;
    try { v = JSON.parse(text ?? ""); } catch { throw unavailable("The tool did not return a JSON record"); }
  }
  if (Array.isArray(v)) v = v[0];
  if (v === null || v === undefined) return null;
  if (typeof v !== "object" || Array.isArray(v)) throw bad("connector_mismatch", "The tool did not return a record");
  return v as Record<string, unknown>;
}
