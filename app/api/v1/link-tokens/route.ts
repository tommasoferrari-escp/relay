import { appFromKey, createLinkToken } from "@/lib/apps";
import { ensureDemo } from "@/lib/demo";
import { appUrl } from "@/lib/env";
import { bearer, body, json, route } from "@/lib/http";

/** Server to server: start one consent session for one person. */
export const POST = route(async (req: Request) => {
  await ensureDemo();
  const app = await appFromKey(bearer(req));
  const b = await body(req);
  const lt = await createLinkToken(app, b);
  return json({ ...lt, connect_url: `${appUrl()}/connect/${lt.link_token}` }, 201);
});
