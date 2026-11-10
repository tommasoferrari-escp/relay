import { appFromKey, getGrant, mintAgentToken } from "@/lib/apps";
import { appUrl } from "@/lib/env";
import { denied, notFound } from "@/lib/errors";
import { bearer, json, route } from "@/lib/http";

/** Issue the token an AI agent uses over MCP. It works for this one grant only; issuing a new one retires the old one. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const app = await appFromKey(bearer(req));
  const grant = await getGrant((await params).id);
  if (!grant || grant.app_id !== app.id) throw notFound("grant_not_found", "No such grant for this app");
  if (grant.revoked_at || grant.expires_at <= Date.now()) throw denied("grant_inactive", "This grant is no longer active");
  return json({ agent_token: await mintAgentToken(grant), mcp_url: `${appUrl()}/api/mcp` }, 201);
});
