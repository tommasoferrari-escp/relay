import { deny } from "@/lib/connect";
import { assertSameOrigin, json, route } from "@/lib/http";
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  assertSameOrigin(req);
  return json(await deny((await params).token));
});
