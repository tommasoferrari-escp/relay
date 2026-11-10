import { RelayApiError, relayApi } from "@/lib/demo-client";
import { body, json } from "@/lib/http";
import { grantIdOf, handle, personalDemo } from "../../_shared";

type Ctx = { params: Promise<{ demo: string }> };

/** "Start over": the app revokes the grant at Relay, so it can no longer ask about this person. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const demo = personalDemo((await params).demo);
  const grant_id = grantIdOf((await body(req, 2000)).grant_id);
  try {
    await relayApi(demo.appId, `/grants/${encodeURIComponent(grant_id)}`, { method: "DELETE" });
  } catch (e) {
    // A grant Relay no longer knows is already gone, which is what the person asked for.
    if (!(e instanceof RelayApiError && e.code === "grant_not_found")) throw e;
  }
  return json({ status: "revoked" });
});
