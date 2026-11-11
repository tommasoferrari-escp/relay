import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/app/components/Site";
import { Icon, type IconName } from "@/app/components/Icon";
import "./demo.css";

export const metadata: Metadata = { title: "Demos" };

type Demo = { href: string; tone: string; icon: IconName; name: string; what: string; question: string; back: string };

const PERSONAL: Demo[] = [
  { href: "/demo/booking", tone: "amber", icon: "calendar", name: "Luma Tutoring", what: "A tutoring site", question: "When are you free for a lesson?", back: "Up to three time slots" },
  { href: "/demo/trips", tone: "violet", icon: "file", name: "Weekender", what: "A travel site", question: "Which trips would suit you best?", back: "Three trip ids, in order" },
  { href: "/demo/coach", tone: "green", icon: "bank", name: "Pennywise", what: "A budgeting coach", question: "Roughly how much do you spend each month?", back: "Five ranges" },
  { href: "/demo/assistant", tone: "rose", icon: "person", name: "Fernweh Assistant", what: "An AI travel assistant", question: "What should I know for your trip?", back: "The facts you approved" },
];
const COMPANY: Demo[] = [
  { href: "/demo/support", tone: "blue", icon: "database", name: "Northwind Support", what: "A shop's AI support agent", question: "Can this order be refunded?", back: "Yes or no, plus a reason code" },
];

function Rows({ demos }: { demos: Demo[] }) {
  return (
    <ul className="demo-rows">
      {demos.map((d) => (
        <li key={d.href}>
          <Link href={d.href} className={`demo-row tone-${d.tone}`}>
            <span className="demo-who">
              <span className="demo-ico"><Icon name={d.icon} /></span>
              <span><b>{d.name}</b><span className="small muted">{d.what}</span></span>
            </span>
            <span className="demo-ask"><span className="label">It asks</span>&ldquo;{d.question}&rdquo;</span>
            <span className="demo-gets"><span className="label">It gets back</span>{d.back}</span>
            <span className="demo-go">Try it<Icon name="arrow" className="s" /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <Site active="/demo">
      <header className="demo-hero">
        <h1>Try it yourself</h1>
        <p className="lede">Five made-up apps. Each asks Relay one question.</p>
      </header>
      <ol className="demo-steps" aria-label="How a demo works">
        <li><span className="demo-n">1</span><h3>Pick an app</h3><p className="small muted">Made-up companies, real Relay calls.</p></li>
        <li><span className="demo-n">2</span><h3>Approve the question</h3><p className="small muted">Use sample data or your own.</p></li>
        <li><span className="demo-n">3</span><h3>See what crossed</h3><p className="small muted">What the app got, and what stayed inside.</p></li>
      </ol>

      <section className="demo-group">
        <h2 className="d-two">You decide. <span>You approve in a Relay window.</span></h2>
        <Rows demos={PERSONAL} />
      </section>

      <section className="demo-group">
        <h2 className="d-two">The company decides. <span>No window. Its own policy applies.</span></h2>
        <Rows demos={COMPANY} />
      </section>

      <p className="notice" style={{ marginTop: "var(--space-xl)" }}>
        <Icon name="info" />
        <span>Nothing you try here is shared with other visitors.</span>
      </p>
    </Site>
  );
}
