import type { Metadata } from "next";
import Script from "next/script";
import { Site } from "@/app/components/Site";
import { contractInfo } from "@/app/demo/lib/contract-info";
import { getApp } from "@/lib/apps";
import { q } from "@/lib/db";
import { DEMO, ensureDemo } from "@/lib/demo";
import { Playground } from "./Playground";
import "../home.css";
import "./playground.css";

export const metadata: Metadata = { title: "Playground" };
export const dynamic = "force-dynamic";

// Hausly registered more totals, but its demo approval covers only this one.
const TOTALS = ["income"];
const CHECKS = ["order-refundable", "order-cancellable", "needs-manager"];

/** Everything listed here is read from what the five demo apps registered with Relay, so the page never shows a definition that does not exist. */
export default async function Page() {
  await ensureDemo();
  // The demo apps keep their first internal names: `trips` is Tarifa, `coach` is Hausly, `assistant` is Kredito.
  const [tarifa, hausly, kredito, support] = await Promise.all([getApp(DEMO.trips), getApp(DEMO.coach), getApp(DEMO.assistant), getApp(DEMO.support)]);
  const set = tarifa?.config.candidate_sets?.["health-tariffs"];
  const aggregates = hausly?.config.aggregates ?? {};
  const checks = support?.config.checks ?? {};
  const profile = kredito?.config.profiles?.["loan-precheck"];
  // The playground plays the company here, as the support demo does: these are Northwind's own sample order ids.
  const orders = (await q<{ order_id: string }>("select order_id from demo_orders order by order_id limit 8")).map((r) => r.order_id);

  return (
    <Site active="/playground">
      <Script src="/sdk/relay.js" strategy="afterInteractive" />
      <header className="pg-hero">
        <h1>Ask Relay a question</h1>
        <p className="lede">Real calls on sample data. No sign-in.</p>
      </header>
      <Playground
        contracts={{
          slots: contractInfo("find_slots"),
          rank: contractInfo("rank_options"),
          check: contractInfo("check"),
          totals: contractInfo("aggregate"),
          profile: contractInfo("profile"),
        }}
        options={(set?.items ?? []).map(({ id, label }) => ({ id, label }))}
        totals={TOTALS.filter((id) => aggregates[id]).map((id) => ({ id, title: aggregates[id].title }))}
        checks={CHECKS.filter((id) => checks[id]).map((id) => ({ id, title: checks[id].title }))}
        orders={orders}
        attributes={(profile?.attributes ?? []).map((a) => ({ key: a.key, label: a.label, options: a.options.map((o) => ({ id: o.id, label: o.label })) }))}
      />
    </Site>
  );
}
