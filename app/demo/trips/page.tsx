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
      lede="A travel site wants to show you the trips you are most likely to enjoy. It does not need to know why you would enjoy them."
      steps={[
        { title: "The app asks", text: "Weekender registered eight trip ideas with Relay. It asks which three suit you best." },
        { title: "You approve", text: "A Relay window opens. You share a few notes about yourself there, or use the sample notes, and approve." },
        { title: "What comes back", text: "Three trip ids in order. No scores, no reasons, nothing from your notes." },
      ]}
    >
      <TripsDemo title={set?.title ?? "Weekend trips"} trips={trips} contract={contractInfo("rank_options")} />
    </DemoFrame>
  );
}
