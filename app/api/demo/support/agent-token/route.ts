import { DEMO, demoSupportGrant } from "@/lib/demo";
import { relayApi } from "@/lib/demo-client";
import { json } from "@/lib/http";
import { handle } from "../../_shared";

/** Mint the token a real AI agent uses over MCP. It is bound to the support policy grant; a new one retires the old one. */
export const POST = handle(async () => {
  const { grant } = await demoSupportGrant();
  const t = await relayApi<{ agent_token: string; mcp_url: string }>(DEMO.support, `/grants/${encodeURIComponent(grant.id)}/agent-token`, { method: "POST", body: {} });
  if (typeof t.agent_token !== "string" || typeof t.mcp_url !== "string") throw new Error("unexpected agent token response");
  return json({ agent_token: t.agent_token, mcp_url: t.mcp_url });
});
