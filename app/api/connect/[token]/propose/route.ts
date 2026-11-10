import { proposeProfiles } from "@/lib/connect";
import { deviceFromRequest } from "@/lib/device";
import { assertSameOrigin, json, route } from "@/lib/http";
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  assertSameOrigin(req);
  return json({ profiles: await proposeProfiles((await params).token, deviceFromRequest(req)) });
});
