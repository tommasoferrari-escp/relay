import { revokeFromReceipt } from "@/lib/connect";
import { assertSameOrigin, body, json, route } from "@/lib/http";
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  assertSameOrigin(req);
  await revokeFromReceipt((await params).token, String((await body(req)).grant_id ?? ""));
  return json({ ok: true });
});
