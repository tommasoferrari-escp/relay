import { one } from "@/lib/db";
import { DEMO, demoSupportGrant } from "@/lib/demo";
import { relayApi } from "@/lib/demo-client";
import { body, json } from "@/lib/http";
import { SUPPORT_CHECKS, handle, invalid } from "../../_shared";

type Row = { order_id: string; customer_name: string; email: string; address: string; items: string; total: number; status: string; delivered_at: number | null; final_sale: boolean; notes: string };

/**
 * The support agent asks one registered yes/no question about one order.
 * The answer comes from Relay's public API. The full record is read separately, straight from Northwind's own table,
 * only so the page can show what stayed inside. Here the demo plays the company.
 */
export const POST = handle(async (req: Request) => {
  const b = await body(req, 2000);
  const check = SUPPORT_CHECKS.find((c) => c === b.check);
  if (!check) throw invalid(`check must be one of: ${SUPPORT_CHECKS.join(", ")}`, "invalid_check");
  const order_id = typeof b.order_id === "string" ? b.order_id.trim().toUpperCase() : "";
  if (!/^NW-[0-9]{4}$/.test(order_id)) throw invalid("Order ids look like NW-1001", "invalid_order_id");

  const { grant } = await demoSupportGrant();
  const run = await relayApi(DEMO.support, "/operations/check", { body: { grant_id: grant.id, input: { check, params: { order_id } } } });

  const row = await one<Row>("select order_id, customer_name, email, address, items, total, status, delivered_at, final_sale, notes from demo_orders where order_id = $1", [order_id]);
  const record = row && {
    order_id: row.order_id, customer_name: row.customer_name, email: row.email, address: row.address, items: row.items,
    total: Number(row.total), status: row.status,
    delivered_at: row.delivered_at === null || row.delivered_at === undefined ? null : new Date(Number(row.delivered_at)).toISOString(),
    final_sale: !!row.final_sale, notes: row.notes,
  };
  return json({ order_id, check, run, record });
});
