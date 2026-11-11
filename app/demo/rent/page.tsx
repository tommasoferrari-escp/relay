import type { Metadata } from "next";
import { getApp } from "@/lib/apps";
import { DEMO, ensureDemo } from "@/lib/demo";
import { DemoFrame } from "../components/DemoFrame";
import { contractInfo } from "../lib/contract-info";
import { RentDemo } from "./RentDemo";

export const metadata: Metadata = { title: "Hausly demo" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await ensureDemo();
  const income = (await getApp(DEMO.coach))?.config.aggregates?.income;
  return (
    <DemoFrame
      kind="Totals as ranges"
      name="Hausly"
      lede="A rental site needs to know you can afford the flat, not your statements."
      swap={{ today: "Payslips and three months of bank statements", relay: "One income range" }}
      steps={[
        { title: "The app asks", text: "Your monthly income, as a range." },
        { title: "You approve", text: "Share a bank export or use the sample." },
        { title: "What comes back", text: "One range. Hausly stores no payslips or statements." },
      ]}
    >
      <RentDemo registered={!!income} title={income?.title ?? "Income per month"} contract={contractInfo("aggregate")} />
    </DemoFrame>
  );
}
