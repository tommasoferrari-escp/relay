import type { Metadata } from "next";
import { getApp } from "@/lib/apps";
import { DEMO, ensureDemo } from "@/lib/demo";
import { DemoFrame } from "../components/DemoFrame";
import { contractInfo } from "../lib/contract-info";
import { InsuranceDemo } from "./InsuranceDemo";

export const metadata: Metadata = { title: "Tarifa demo" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await ensureDemo();
  const set = (await getApp(DEMO.trips))?.config.candidate_sets?.["health-tariffs"];
  const tariffs = (set?.items ?? []).map(({ id, label, description }) => ({ id, label, description }));
  return (
    <DemoFrame
      kind="Rank options"
      name="Tarifa"
      lede="A comparison site needs your best tariffs, not your medical history."
      swap={{ today: "A health questionnaire with your diagnoses", relay: "Which three tariffs fit. No diagnoses." }}
      steps={[
        { title: "The app asks", text: "Which three of eight tariffs fit you best?" },
        { title: "You approve", text: "Share a health summary, or use the sample." },
        { title: "What comes back", text: "Three tariff ids in order. Tarifa holds no health data." },
      ]}
    >
      <InsuranceDemo title={set?.title ?? "Supplementary health tariffs"} tariffs={tariffs} contract={contractInfo("rank_options")} />
    </DemoFrame>
  );
}
