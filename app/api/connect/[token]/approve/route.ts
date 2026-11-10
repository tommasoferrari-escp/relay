import { approve } from "@/lib/connect";
import { deviceFromRequest } from "@/lib/device";
import { assertSameOrigin, body, json, route } from "@/lib/http";
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  assertSameOrigin(req);
  return json(await approve((await params).token, await body(req), deviceFromRequest(req)), 201);
});
