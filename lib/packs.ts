import type { AppConfig, CheckDef, LookupDef } from "./config";

/**
 * Ready-made questions for the tools most companies start with. A company ticks the ones it wants after it has connected
 * the tool; each becomes an ordinary registered question it can read and change. Nothing here is switched on by itself,
 * and an agent still only gets the questions the company ticks for it.
 *
 * Every definition was written from the tool's public API reference in December 2026. None has run with a real account yet,
 * and the console says so next to each pack.
 */
type Without<T> = Omit<T, "connector">;
export type PackQuestion =
  | { id: string; kind: "check"; team: string; def: Without<CheckDef> }
  | { id: string; kind: "lookup"; team: string; def: Without<LookupDef> };
export type Pack = { tool: string; name: string; questions: PackQuestion[] };

const NUMBER_ID = { pattern: "[0-9]{1,20}" };

export const PACKS: Pack[] = [
  {
    tool: "stripe", name: "Stripe", questions: [
      { id: "invoice_paid", kind: "check", team: "Finance", def: { title: "Is this invoice paid?", path: "/invoices/{invoice_id}", params: { invoice_id: { pattern: "in_[A-Za-z0-9]{8,60}" } },
        conditions: [{ field: "status", op: "eq", value: "paid", fail: "not_paid" }] } },
      { id: "refund_possible", kind: "check", team: "Support", def: { title: "Can this payment be refunded?", path: "/charges/{charge_id}", params: { charge_id: { pattern: "(ch|py)_[A-Za-z0-9]{8,60}" } },
        conditions: [{ field: "paid", op: "is_true", fail: "not_paid" }, { field: "refunded", op: "is_false", fail: "already_refunded" }, { field: "disputed", op: "is_false", fail: "disputed" }, { field: "created", op: "within_days", value: 30, fail: "older_than_30_days" }] } },
      { id: "subscription_active", kind: "check", team: "Support", def: { title: "Is this subscription active?", path: "/subscriptions/{subscription_id}", params: { subscription_id: { pattern: "sub_[A-Za-z0-9]{8,60}" } },
        conditions: [{ field: "status", op: "in", value: ["active", "trialing"], fail: "not_active" }] } },
      { id: "invoice_status", kind: "lookup", team: "Finance", def: { title: "Invoice status and due date", path: "/invoices/{invoice_id}", params: { invoice_id: { pattern: "in_[A-Za-z0-9]{8,60}" } },
        fields: { status: { from: "status", type: "enum", values: ["draft", "open", "paid", "uncollectible", "void"] }, due_on: { from: "due_date", type: "date" } } } },
    ],
  },
  {
    tool: "hubspot", name: "HubSpot", questions: [
      { id: "is_customer", kind: "check", team: "Sales", def: { title: "Is this contact a customer?", path: "/contacts/email/{email}", params: { email: { pattern: "[A-Za-z0-9._%+-]{1,40}@[A-Za-z0-9.-]{1,22}" } },
        conditions: [{ field: "lifecyclestage", op: "eq", value: "customer", fail: "not_a_customer" }] } },
      { id: "deal_open", kind: "check", team: "Sales", def: { title: "Is this deal still open?", path: "/deals/{deal_id}", params: { deal_id: NUMBER_ID },
        conditions: [{ field: "dealstage", op: "not_in", value: ["closedwon", "closedlost"], fail: "deal_closed" }] } },
      { id: "deal_stage", kind: "lookup", team: "Sales", def: { title: "Deal stage and close date", path: "/deals/{deal_id}", params: { deal_id: NUMBER_ID },
        fields: { stage: { from: "dealstage", type: "enum", values: ["appointmentscheduled", "qualifiedtobuy", "presentationscheduled", "decisionmakerboughtin", "contractsent", "closedwon", "closedlost"] }, closes_on: { from: "closedate", type: "date" } } } },
    ],
  },
  {
    tool: "shopify", name: "Shopify", questions: [
      { id: "order_shipped", kind: "check", team: "Operations", def: { title: "Has this order shipped?", path: "/orders/{id}", params: { id: NUMBER_ID },
        conditions: [{ field: "cancelledAt", op: "is_false", fail: "cancelled" }, { field: "displayFulfillmentStatus", op: "eq", value: "FULFILLED", fail: "not_shipped_yet" }] } },
      { id: "order_paid", kind: "check", team: "Finance", def: { title: "Is this order paid?", path: "/orders/{id}", params: { id: NUMBER_ID },
        conditions: [{ field: "displayFinancialStatus", op: "eq", value: "PAID", fail: "not_paid" }] } },
      { id: "order_status", kind: "lookup", team: "Support", def: { title: "Order status and order date", path: "/orders/{id}", params: { id: NUMBER_ID },
        fields: {
          shipping: { from: "displayFulfillmentStatus", type: "enum", values: ["UNFULFILLED", "PARTIALLY_FULFILLED", "FULFILLED", "IN_PROGRESS", "ON_HOLD", "SCHEDULED", "RESTOCKED"] },
          payment: { from: "displayFinancialStatus", type: "enum", values: ["PENDING", "AUTHORIZED", "PARTIALLY_PAID", "PAID", "PARTIALLY_REFUNDED", "REFUNDED", "VOIDED", "EXPIRED"] },
          ordered_on: { from: "createdAt", type: "date" },
        } } },
    ],
  },
  {
    tool: "personio", name: "Personio", questions: [
      { id: "employed_now", kind: "check", team: "HR", def: { title: "Does this person work here now?", path: "/v2/persons/{id}", params: { id: NUMBER_ID },
        conditions: [{ field: "status", op: "eq", value: "ACTIVE", fail: "not_employed_now" }] } },
    ],
  },
];

export const packFor = (tool: string): Pack | undefined => PACKS.find((p) => p.tool === tool);
/** The id a pack question gets in a company's own list. */
export const packId = (pack: Pack, q: PackQuestion): string => `${pack.tool}_${q.id}`;

/**
 * Add the ticked questions of one pack to a configuration, bound to one connected tool.
 * A question whose id is already registered is left as it is, so a company's own changes are never overwritten.
 */
export function addPack(config: AppConfig, pack: Pack, connector: string, ids: string[]): { config: AppConfig; added: number } {
  const next: AppConfig = { ...config, checks: { ...(config.checks ?? {}) }, lookups: { ...(config.lookups ?? {}) } };
  let added = 0;
  for (const q of pack.questions) {
    if (!ids.includes(q.id)) continue;
    const id = packId(pack, q);
    if (next.checks![id] || next.lookups![id]) continue;
    if (q.kind === "check") next.checks![id] = { ...q.def, connector };
    else next.lookups![id] = { ...q.def, connector };
    added++;
  }
  if (!Object.keys(next.lookups!).length) delete next.lookups;
  return { config: next, added };
}
