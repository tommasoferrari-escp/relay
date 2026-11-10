import { relayApi } from "@/lib/demo-client";
import { body, json } from "@/lib/http";
import { handle, originOf, personalDemo, subjectOf } from "../../_shared";

type Ctx = { params: Promise<{ demo: string }> };

/** Step 1 of a personal demo: the app's backend asks Relay for a one-time link to the consent window. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const demo = personalDemo((await params).demo);
  const b = await body(req, 2000);
  const subject = subjectOf(b.subject);
  const origin = originOf(b.origin);
  const lt = await relayApi<{ link_token: string; expires_at: string }>(demo.appId, "/link-tokens", {
    body: { subject, operations: [demo.operation], origin, return_url: `${origin}/demo/${demo.slug}`, ...demo.scope },
  });
  return json({ link_token: lt.link_token, expires_at: lt.expires_at });
});
