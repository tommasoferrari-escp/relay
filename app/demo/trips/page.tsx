import type { Metadata } from "next";
import { getApp } from "@/lib/apps";
import { DEMO, ensureDemo } from "@/lib/demo";
import { DemoFrame } from "../components/DemoFrame";
import { contractInfo } from "../lib/contract-info";
import { TripsDemo } from "./TripsDemo";

export const metadata: Metadata = { title: "Weekender demo" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await ensureDemo();
  const set = (await getApp(DEMO.trips))?.config.candidate_sets?.["weekend-trips"];
  const trips = (set?.items ?? []).map(({ id, label, description }) => ({ id, label, description }));
  return (
    <DemoFrame
      kind="Rank options"
      name="Weekender"
      lede="A travel site wants your best trips. It does not need the reasons."
      steps={[
        { title: "The app asks", text: "Which three of eight trips suit you best?" },
        { title: "You approve", text: "Share a few notes, or use the sample." },
        { title: "What comes back", text: "Three trip ids in order. No scores, no reasons." },
      ]}
    >
      <TripsDemo title={set?.title ?? "Weekend trips"} trips={trips} contract={contractInfo("rank_options")} />
    </DemoFrame>
  );
}
