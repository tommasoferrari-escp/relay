import { removeSource } from "@/lib/connect";
import { deviceFromRequest } from "@/lib/device";
import { assertSameOrigin, json, route } from "@/lib/http";
export const DELETE = route(async (req: Request, { params }: { params: Promise<{ token: string; id: string }> }) => {
  assertSameOrigin(req);
  const p = await params;
  await removeSource(p.token, p.id, deviceFromRequest(req));
  return json({ ok: true });
});
