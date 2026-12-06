import { type Grant, getApp, grantFromAgentToken } from "./apps";
import { CONTRACTS } from "./contracts";
import { runForGrant } from "./engine";
import { RelayError, unauthorized } from "./errors";

const PROTOCOL = "2025-06-18";
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Tools are the operations this grant covers, described by their contracts. The descriptions are fixed text from the public catalogue. */
async function toolsFor(grant: Grant) {
  const app = await getApp(grant.app_id);
  return grant.operations.filter((op) => CONTRACTS[op]).map((op) => {
    const c = CONTRACTS[op];
    const scope: string[] = [];
    if (op === "rank_options") scope.push(`candidate_set is one of: ${Object.keys(grant.params.candidate_sets ?? {}).join(", ")}`);
    if (op === "aggregate") scope.push(`aggregate is one of: ${Object.keys(grant.params.aggregates ?? {}).join(", ")}`);
    if (op === "profile") scope.push(`profile is one of: ${Object.keys(grant.params.profiles ?? {}).join(", ")}`);
    if (op === "check") scope.push(...Object.keys(grant.params.checks ?? {}).map((id) => `check "${id}": ${app?.config.checks?.[id]?.title ?? ""} (params: ${Object.keys(app?.config.checks?.[id]?.params ?? {}).join(", ") || "none"})`));
    if (op === "lookup") scope.push(...Object.keys(grant.params.lookups ?? {}).map((id) => `lookup "${id}": ${app?.config.lookups?.[id]?.title ?? ""} (params: ${Object.keys(app?.config.lookups?.[id]?.params ?? {}).join(", ") || "none"}; returns: ${Object.keys(app?.config.lookups?.[id]?.fields ?? {}).join(", ")})`));
    return {
      name: op,
      title: c.title,
      description: `${c.summary} You receive: ${c.consent.gets}. You never receive: ${c.consent.never_sees}.${scope.length ? ` Allowed here: ${scope.join("; ")}.` : ""}`,
      inputSchema: c.input,
      outputSchema: c.output,
      annotations: { readOnlyHint: true, openWorldHint: false },
    };
  });
}

/**
 * Stateless MCP over HTTP. The bearer token must be an agent token minted for one grant; nothing else is accepted.
 * `agent` is set on an agent's own address (/api/mcp/<agent id>): there the token must belong to that agent. A token of
 * another agent, of another company or of a person's grant gets the same answer as an unknown token.
 */
export async function handleMcp(token: string | null, msg: Rpc, agent?: string): Promise<object | null> {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(msg?.id, -32600, "Invalid request");
  const grant = await grantFromAgentToken(token); // throws 401 for API keys, provider tokens, revoked or unknown tokens
  if (agent !== undefined && (grant.kind !== "policy" || !grant.subject_id || grant.subject_id !== agent)) throw unauthorized("Unknown or revoked agent token");
  switch (msg.method) {
    case "initialize":
      return ok(msg.id, { protocolVersion: typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : PROTOCOL, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "relay", title: "Relay", version: "0.1.0" }, instructions: "Relay runs approved operations on private data and returns only the result. You cannot read the underlying records." });
    case "notifications/initialized":
    case "notifications/cancelled":
      return null;
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, { tools: await toolsFor(grant) });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      if (!grant.operations.includes(name)) return fail(msg.id, -32602, `Unknown tool: ${name}`);
      try {
        const r = await runForGrant(grant, name, msg.params?.arguments ?? {});
        return ok(msg.id, { content: [{ type: "text", text: JSON.stringify(r.result) }], structuredContent: r.result, isError: false, _meta: { receipt_id: r.receipt_id, cached: r.cached, budget: r.budget } });
      } catch (e) {
        if (e instanceof RelayError) return ok(msg.id, { content: [{ type: "text", text: `${e.code}: ${e.message}` }], isError: true });
        throw e;
      }
    }
    default:
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}
