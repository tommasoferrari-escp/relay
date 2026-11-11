import type { Metadata } from "next";
import { getApp } from "@/lib/apps";
import { q } from "@/lib/db";
import { DEMO, ensureDemo } from "@/lib/demo";
import { DemoFrame } from "../components/DemoFrame";
import { contractInfo } from "../lib/contract-info";
import { SupportConsole } from "./SupportConsole";

export const metadata: Metadata = { title: "Northwind Support demo" };
export const dynamic = "force-dynamic";

const CHECKS = ["order-refundable", "order-cancellable", "needs-manager"];
const TOTALS = ["at-risk-customers", "iceland-customers"];

export default async function Page() {
  await ensureDemo();
  const config = (await getApp(DEMO.support))?.config ?? {};
  // The demo plays the company here: these are Northwind's own order ids, read from its own table.
  const orders = (await q<{ order_id: string }>("select order_id from demo_orders order by order_id limit 20")).map((r) => r.order_id);
  const checks = CHECKS.filter((id) => config.checks?.[id]).map((id) => ({ id, title: config.checks![id].title }));
  const totals = TOTALS.filter((id) => config.aggregates?.[id]).map((id) => ({ id, title: config.aggregates![id].title }));
  return (
    <DemoFrame
      sdk={false}
      kind="Company data"
      name="Northwind Support"
      lede="An AI support agent gets yes or no. Never the customer record."
      steps={[
        { title: "The agent asks", text: "One of three questions Northwind registered." },
        { title: "Northwind decided in advance", text: "No window. Relay enforces Northwind's policy on every call." },
        { title: "What comes back", text: "Yes or no, plus a reason code." },
      ]}
    >
      <SupportConsole orders={orders} checks={checks} totals={totals} checkContract={contractInfo("check")} totalsContract={contractInfo("aggregate")} />
    </DemoFrame>
  );
}
