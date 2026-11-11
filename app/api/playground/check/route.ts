import { DEMO, demoSupportGrant } from "@/lib/demo";
import { relayApi } from "@/lib/demo-client";
import { body, json } from "@/lib/http";
import { SUPPORT_CHECKS, handle, invalid } from "../../demo/_shared";

/**
 * One question Northwind never registered. The playground offers it so a visitor can watch Relay refuse.
 * It is a fixed id, sent to Relay like any other, and Relay answers `unknown_check` before reading anything.
 */
const UNREGISTERED = "customer-address";
const ALLOWED = [...SUPPORT_CHECKS, UNREGISTERED] as const;

/**
 * The playground's yes/no question about one order, under Northwind's standing policy.
 * The app id and the grant are fixed here, never taken from the browser. Unlike the support demo this route
 * returns only what Relay released (no order record), and it lets Relay itself judge the order id format,
 * so an id in the wrong format comes back as Relay's own refusal (`invalid_params`).
 */
export const POST = handle(async (req: Request) => {
  const b = await body(req, 2000);
  const check = ALLOWED.find((c) => c === b.check);
  if (!check) throw invalid(`check must be one of: ${ALLOWED.join(", ")}`, "invalid_check");
  const order_id = typeof b.order_id === "string" ? b.order_id.trim().toUpperCase() : "";
  if (!/^[A-Z0-9-]{1,12}$/.test(order_id)) throw invalid("An order id is 1 to 12 letters, digits or dashes", "invalid_order_id");

  const { grant } = await demoSupportGrant();
  const run = await relayApi(DEMO.support, "/operations/check", { body: { grant_id: grant.id, input: { check, params: { order_id } } } });
  return json({ run });
});
