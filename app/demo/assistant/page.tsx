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
      lede="A travel assistant needs a few basics about you. You pick which."
      steps={[
        { title: "The app asks", text: "Five basics: diet, airport, trip style, budget, company." },
        { title: "You approve", text: "Relay suggests answers. You tick which to pass on." },
        { title: "What comes back", text: "Only the answers you ticked. Never your notes." },
      ]}
    >
      <AssistantDemo title={form?.title ?? "Your travel basics"} attributes={attributes} contract={contractInfo("profile")} />
    </DemoFrame>
  );
}
