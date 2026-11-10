import { appFromKey } from "@/lib/apps";
import { ensureDemo } from "@/lib/demo";
import { runOperation } from "@/lib/engine";
import { bearer, body, json, route } from "@/lib/http";

/** Server to server: run one registered operation under a grant. Only the contract-checked result is returned. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ name: string }> }) => {
  await ensureDemo();
  const app = await appFromKey(bearer(req));
  const { name } = await params;
  const b = await body(req);
  return json(await runOperation({ app, grantId: b.grant_id, operation: name, input: b.input ?? {}, channel: "api" }));
});
