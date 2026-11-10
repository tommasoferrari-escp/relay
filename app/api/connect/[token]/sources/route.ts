import { addSource } from "@/lib/connect";
import { ensureDevice } from "@/lib/device";
import { assertSameOrigin, body, json, route } from "@/lib/http";
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  assertSameOrigin(req);
  const { device, setCookie } = ensureDevice(req);
  return json(await addSource((await params).token, await body(req, 4_200_000), device), 201, setCookie);
});
