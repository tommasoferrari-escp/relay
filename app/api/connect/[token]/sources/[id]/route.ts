import { removeSource } from "@/lib/connect";
import { json, route } from "@/lib/http";
export const DELETE = route(async (_req: Request, { params }: { params: Promise<{ token: string; id: string }> }) => {
  const p = await params;
  await removeSource(p.token, p.id);
  return json({ ok: true });
});
