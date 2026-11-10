import type { Metadata } from "next";
import { getApp } from "@/lib/apps";
import { DEMO, ensureDemo } from "@/lib/demo";
import { DemoFrame } from "../components/DemoFrame";
import { contractInfo } from "../lib/contract-info";
import { AssistantDemo } from "./AssistantDemo";

export const metadata: Metadata = { title: "Fernweh Assistant demo" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await ensureDemo();
  const form = (await getApp(DEMO.assistant))?.config.profiles?.traveller;
  const attributes = (form?.attributes ?? []).map((a) => ({ key: a.key, label: a.label, options: a.options.map((o) => ({ id: o.id, label: o.label })) }));
  return (
    <DemoFrame
      kind="Profile facts"
      name="Fernweh Assistant"
      lede="An AI travel assistant works better when it knows a few basics about you. You decide which ones, one by one."
      steps={[
        { title: "The app asks", text: "Fernweh registered a short form with Relay: diet, home airport, trip style, budget and who you travel with." },
        { title: "You approve", text: "A Relay window opens. Relay suggests an answer for each question from notes you share. You tick the ones to pass on." },
        { title: "What comes back", text: "Only the answers you ticked, each one a choice from Fernweh's own list. Never the notes behind them." },
      ]}
    >
      <AssistantDemo title={form?.title ?? "Your travel basics"} attributes={attributes} contract={contractInfo("profile")} />
    </DemoFrame>
  );
}
