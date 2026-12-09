import type { Metadata } from "next";
import { DemoFrame } from "../components/DemoFrame";
import { AskDemo } from "./AskDemo";

export const metadata: Metadata = { title: "AI tools on company data demo" };
export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <DemoFrame
      sdk={false}
      kind="AI tools on company data"
      name="Northwind's AI tool"
      lede="Lena runs operations. Her AI tool gets enough to do the job, and no records."
      steps={[
        { title: "Lena asks", text: "In plain words, in her AI tool." },
        { title: "The AI tool asks Relay", text: "Only questions Northwind registered." },
        { title: "Relay passes on the answer", text: "The records stay inside." },
      ]}
    >
      <AskDemo />
    </DemoFrame>
  );
}
