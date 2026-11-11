import type { Metadata } from "next";
import { DemoFrame } from "../components/DemoFrame";
import { contractInfo } from "../lib/contract-info";
import { BookingDemo } from "./BookingDemo";

export const metadata: Metadata = { title: "Luma Tutoring demo" };

export default function Page() {
  return (
    <DemoFrame
      kind="Find free times"
      name="Luma Tutoring"
      lede="A tutoring site needs your free times, not your calendar."
      steps={[
        { title: "The app asks", text: "Up to three free times for a lesson." },
        { title: "You approve", text: "Pick a calendar and approve this one question." },
        { title: "What comes back", text: "Start and end times. No titles, people or places." },
      ]}
    >
      <BookingDemo contract={contractInfo("find_slots")} />
    </DemoFrame>
  );
}
