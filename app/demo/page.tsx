import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/app/components/Site";
import { Icon } from "@/app/components/Icon";
import "./demo.css";

export const metadata: Metadata = { title: "Demos" };

const DEMOS: { href: string; name: string; kind: string; who: string; personal: boolean; text: string; back: string }[] = [
  { href: "/demo/booking", name: "Luma Tutoring", kind: "Find free times", who: "Personal data", personal: true, text: "A tutoring site finds lesson times that fit your calendar.", back: "Up to three time slots" },
  { href: "/demo/trips", name: "Weekender", kind: "Rank options", who: "Personal data", personal: true, text: "A travel site puts its eight trip ideas in the order that suits you.", back: "Three trip ids, in order" },
  { href: "/demo/coach", name: "Pennywise", kind: "Totals as ranges", who: "Personal data", personal: true, text: "A budgeting coach gives advice from rough monthly totals.", back: "Five ranges" },
  { href: "/demo/assistant", name: "Fernweh Assistant", kind: "Profile facts", who: "Personal data", personal: true, text: "An AI travel assistant skips its questionnaire and gets only the facts you tick.", back: "The facts you approved" },
  { href: "/demo/support", name: "Northwind Support", kind: "Yes or no checks", who: "Company data", personal: false, text: "An AI support agent answers order questions without seeing the customer record.", back: "Yes or no, plus a reason code" },
];

export default function Page() {
  return (
    <Site active="/demo">
      <header className="demo-hero">
        <h1>Five apps, five answers</h1>
        <p className="lede">
          Each demo is a small made-up app that talks to Relay the way a real customer would, through the public API and the browser SDK.
          You approve what is shared, then see side by side what the app received and what stayed inside.
        </p>
      </header>
      <ul className="demo-grid">
        {DEMOS.map((d) => (
          <li key={d.href}>
            <Link href={d.href} className="demo-tile">
              <span className="row between">
                <span className="label">{d.kind}</span>
                <span className={d.personal ? "chip person" : "chip cool"}>{d.who}</span>
              </span>
              <h2>{d.name}</h2>
              <p className="muted">{d.text}</p>
              <span className="demo-back-chip"><span className="label">Comes back</span>{d.back}</span>
              <span className="demo-go">Try it<Icon name="arrow" className="s" /></span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="notice" style={{ marginTop: "var(--space-lg)" }}>
        <Icon name="info" />
        <span>Every visitor is their own test person. The four personal demos open a Relay window where you can use sample data or your own. The company demo needs no window, because the company sets the policy in advance.</span>
      </p>
    </Site>
  );
}
