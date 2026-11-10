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
      lede="A tutoring site needs to know when you are free for a lesson. It does not need to read your calendar."
      steps={[
        { title: "The app asks", text: "Luma asks Relay for up to three free times for a lesson of the length you choose." },
        { title: "You approve", text: "A Relay window opens. You pick a calendar there and approve this one question." },
        { title: "What comes back", text: "Up to three start and end times. No event titles, no people, no places." },
      ]}
    >
      <BookingDemo contract={contractInfo("find_slots")} />
    </DemoFrame>
  );
}
