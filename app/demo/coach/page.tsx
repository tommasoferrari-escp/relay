import type { Metadata } from "next";
import { getApp } from "@/lib/apps";
import { DEMO, ensureDemo } from "@/lib/demo";
import { DemoFrame } from "../components/DemoFrame";
import { contractInfo } from "../lib/contract-info";
import { CoachDemo } from "./CoachDemo";

export const metadata: Metadata = { title: "Pennywise demo" };
export const dynamic = "force-dynamic";

const ORDER = ["groceries", "eating-out", "subscriptions", "total-spend", "income"];

export default async function Page() {
  await ensureDemo();
  const registered = (await getApp(DEMO.coach))?.config.aggregates ?? {};
  const totals = ORDER.filter((id) => registered[id]).map((id) => ({ id, title: registered[id].title }));
  return (
    <DemoFrame
      kind="Totals as ranges"
      name="Pennywise"
      lede="A budgeting coach can give useful advice from rough monthly totals. It does not need your bank statement."
      steps={[
        { title: "The app asks", text: "Pennywise asks Relay for five monthly totals, such as groceries and income, each as a rough range." },
        { title: "You approve", text: "A Relay window opens. You share a bank export there, or use the sample history, and approve the five totals." },
        { title: "What comes back", text: "Five ranges, one per total. No transactions, no shop names, no exact amounts." },
      ]}
    >
      <CoachDemo totals={totals} contract={contractInfo("aggregate")} />
    </DemoFrame>
  );
}
