import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/app/components/Site";

export const metadata: Metadata = { title: "Demos" };

const DEMOS: { href: string; name: string; kind: string; who: string; pill: string; text: string; back: string }[] = [
  { href: "/demo/booking", name: "Luma Tutoring", kind: "Find free times", who: "Personal data", pill: "p-g", text: "A tutoring site finds lesson times that fit your calendar.", back: "Up to three time slots" },
  { href: "/demo/trips", name: "Weekender", kind: "Rank options", who: "Personal data", pill: "p-g", text: "A travel site puts its eight trip ideas in the order that suits you.", back: "Three trip ids, in order" },
  { href: "/demo/coach", name: "Pennywise", kind: "Totals as ranges", who: "Personal data", pill: "p-g", text: "A budgeting coach gives advice from rough monthly totals.", back: "Five ranges" },
  { href: "/demo/assistant", name: "Fernweh Assistant", kind: "Profile facts", who: "Personal data", pill: "p-g", text: "An AI travel assistant skips its questionnaire and gets only the facts you tick.", back: "The facts you approved" },
  { href: "/demo/support", name: "Northwind Support", kind: "Yes or no checks", who: "Company data", pill: "p-s", text: "An AI support agent answers order questions without seeing the customer record.", back: "Yes or no, plus a reason code" },
];

export default function Page() {
  return (
    <Site active="/demo">
      <p className="eyebrow">Demos</p>
      <h1>Five apps, five answers</h1>
      <p className="lede">
        Each demo is a small made-up app that talks to Relay the way a real customer would, through the public API and the browser SDK.
        You approve what is shared, then see side by side what the app received and what stayed inside.
      </p>
      <ul className="grid g3" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {DEMOS.map((d) => (
          <li key={d.href} style={{ display: "flex" }}>
            <Link href={d.href} className="card" style={{ flex: 1 }}>
              <p className="lab">{d.kind}</p>
              <h3>{d.name}</h3>
              <p>{d.text}</p>
              <p><b>Comes back:</b> {d.back}</p>
              <p><span className={`pill ${d.pill}`}>{d.who}</span></p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="note" style={{ marginTop: 20 }}>
        Every visitor is their own test person. The four personal demos open a Relay window where you can use sample data or your own. The company demo needs no window, because the company sets the policy in advance.
      </p>
    </Site>
  );
}
