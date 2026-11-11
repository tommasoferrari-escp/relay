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
      lede="A budgeting coach needs rough monthly totals, not your bank statement."
      steps={[
        { title: "The app asks", text: "Five monthly totals, each as a rough range." },
        { title: "You approve", text: "Share a bank export or use the sample." },
        { title: "What comes back", text: "Five ranges. No transactions, shop names or exact amounts." },
      ]}
    >
      <CoachDemo totals={totals} contract={contractInfo("aggregate")} />
    </DemoFrame>
  );
}
