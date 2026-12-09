import { one } from "@/lib/db";
import { DEMO, demoSupportGrant } from "@/lib/demo";
import { RelayApiError, relayApi } from "@/lib/demo-client";
import { body, json } from "@/lib/http";
import { handle, invalid } from "../../_shared";

/**
 * One of three fixed prompts a person gives the company's AI tool. The tool's side is scripted: for each prompt it asks Relay
 * a fixed list of questions over the public API, under the same standing grant as the support demo. Every answer and every
 * refusal below is what Relay returned. The last prompt asks for something Northwind never registered, to show the refusal.
 */
type Ask = { kind: "check" | "aggregate"; id: string; params?: Record<string, string> };
const ORDER = "NW-1001";
const PROMPTS: Record<string, Ask[]> = {
  week: [{ kind: "aggregate", id: "at-risk-customers" }, { kind: "aggregate", id: "iceland-customers" }],
  refund: [{ kind: "check", id: "order-refundable", params: { order_id: ORDER } }, { kind: "check", id: "needs-manager", params: { order_id: ORDER } }],
  emails: [{ kind: "aggregate", id: "customer-emails" }],
};

export const POST = handle(async (req: Request) => {
  const b = await body(req, 500);
  const asks = typeof b.prompt === "string" && Object.prototype.hasOwnProperty.call(PROMPTS, b.prompt) ? PROMPTS[b.prompt] : null;
  if (!asks) throw invalid(`prompt must be one of: ${Object.keys(PROMPTS).join(", ")}`, "invalid_prompt");
  const { app, grant } = await demoSupportGrant();
  const steps = [];
  for (const a of asks) {
    const title = (a.kind === "check" ? app.config.checks?.[a.id]?.title : app.config.aggregates?.[a.id]?.title) ?? null;
    try {
      const input = a.kind === "check" ? { check: a.id, params: a.params } : { aggregate: a.id };
      const run = await relayApi(DEMO.support, `/operations/${a.kind}`, { body: { grant_id: grant.id, input } });
      steps.push({ ...a, title, result: run.result, receipt: run.receipt_id ?? null });
    } catch (e) {
      if (!(e instanceof RelayApiError)) throw e;
      steps.push({ ...a, title, refused: { code: e.code, message: e.message } });
    }
  }
  // The demo plays the company here: it counts its own tables only to show how much stayed inside.
  const customers = (await one<{ n: number }>("select count(*)::int as n from demo_customers"))?.n ?? 0;
  const orders = (await one<{ n: number }>("select count(*)::int as n from demo_orders"))?.n ?? 0;
  return json({ prompt: b.prompt, order: ORDER, steps, inside: { customers, orders } });
});
