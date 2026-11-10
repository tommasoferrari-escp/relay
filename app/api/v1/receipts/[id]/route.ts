import { appFromKey } from "@/lib/apps";
import { getEvent } from "@/lib/audit";
import { notFound } from "@/lib/errors";
import { bearer, json, route } from "@/lib/http";

export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const app = await appFromKey(bearer(req));
  const ev = await getEvent((await params).id);
  if (!ev || ev.app_id !== app.id || ev.type !== "operation.released") throw notFound("receipt_not_found", "No such receipt for this app");
  return json({ id: ev.id, at: new Date(ev.ts).toISOString(), grant_id: ev.grant_id, operation: ev.operation, contract: ev.detail.contract, output_hash: ev.detail.output_hash, bits: ev.detail.bits, log: { position: ev.seq, hash: ev.hash, previous: ev.prev_hash } });
});
