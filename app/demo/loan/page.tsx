import type { Metadata } from "next";
import { getApp } from "@/lib/apps";
import { DEMO, ensureDemo } from "@/lib/demo";
import { DemoFrame } from "../components/DemoFrame";
import { contractInfo } from "../lib/contract-info";
import { LoanDemo } from "./LoanDemo";

export const metadata: Metadata = { title: "Kredito demo" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await ensureDemo();
  const form = (await getApp(DEMO.assistant))?.config.profiles?.["loan-precheck"];
  const attributes = (form?.attributes ?? []).map((a) => ({ key: a.key, label: a.label, options: a.options.map((o) => ({ id: o.id, label: o.label })) }));
  return (
    <DemoFrame
      kind="Profile facts"
      name="Kredito"
      lede="A loan broker needs a few facts for a pre-check, not your paperwork."
      swap={{ today: "Payslips, work contract and bank statements", relay: "Up to five facts you tick" }}
      steps={[
        { title: "The app asks", text: "Five facts: job, income band, loans, tenure, residence." },
        { title: "You approve", text: "Relay suggests answers from your documents. You tick which to pass on." },
        { title: "What comes back", text: "Only the ticked facts. Kredito never holds your documents." },
      ]}
    >
      <LoanDemo title={form?.title ?? "Your loan pre-check"} attributes={attributes} contract={contractInfo("profile")} />
    </DemoFrame>
  );
}
