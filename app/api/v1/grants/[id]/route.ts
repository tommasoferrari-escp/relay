import { appFromKey, getGrant, meterOf, revokeGrant } from "@/lib/apps";
import { getContract } from "@/lib/contracts";
import { notFound } from "@/lib/errors";
import { bearer, json, route } from "@/lib/http";
import { remaining } from "@/lib/ledger";

type Ctx = { params: Promise<{ id: string }> };
async function load(req: Request, ctx: Ctx) {
  const app = await appFromKey(bearer(req));
  const grant = await getGrant((await ctx.params).id);
  if (!grant || grant.app_id !== app.id) throw notFound("grant_not_found", "No such grant for this app");
  return grant;
}

export const GET = route(async (req: Request, ctx: Ctx) => {
  const g = await load(req, ctx);
  const status = g.revoked_at ? "revoked" : g.expires_at <= Date.now() ? "expired" : "active";
  const budget: Record<string, unknown> = {};
  const meter = await meterOf(g);
  for (const op of g.operations) budget[op] = await remaining(meter, getContract(op)!);
  return json({ id: g.id, kind: g.kind, status, operations: g.operations, scope: { candidate_sets: Object.keys(g.params.candidate_sets ?? {}), aggregates: Object.keys(g.params.aggregates ?? {}), profiles: Object.keys(g.params.profiles ?? {}), checks: Object.keys(g.params.checks ?? {}) }, expires_at: new Date(g.expires_at).toISOString(), budget });
});

export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const g = await load(req, ctx);
  await revokeGrant(g, "app");
  return json({ id: g.id, status: "revoked" });
});
