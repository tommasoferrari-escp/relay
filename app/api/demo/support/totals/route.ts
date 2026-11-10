import { DEMO, demoSupportGrant } from "@/lib/demo";
import { relayApi } from "@/lib/demo-client";
import { json } from "@/lib/http";
import { SUPPORT_TOTALS, handle } from "../../_shared";

/** Company totals for the support team. Each one comes back as a range, or as "too few to show". */
export const POST = handle(async () => {
  const { grant } = await demoSupportGrant();
  const totals: { id: string; run: unknown }[] = [];
  for (const id of SUPPORT_TOTALS) {
    totals.push({ id, run: await relayApi(DEMO.support, "/operations/aggregate", { body: { grant_id: grant.id, input: { aggregate: id } } }) });
  }
  return json({ totals });
});
