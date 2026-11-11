import Link from "next/link";
import { CONTRACTS, contractHash } from "@/lib/contracts";
import { Site } from "./components/Site";
import { Icon } from "./components/Icon";
import { HeroScene } from "./components/HeroScene";
import { HeroRecord, type HeroCase } from "./components/HeroRecord";
import { Stream } from "./components/Stream";
import { Reveal } from "./components/Reveal";
import { LiveCount } from "./components/LiveCount";
import { AgentTile, LimitTile, RotatingWord, Steps, StopTile } from "./components/home/widgets";
import "./home.css";
import "./motion.css";

/** The five operations as the developer section shows them. Results are examples in the exact shape each contract allows; limits and fingerprints are read from the contracts. */
const CASES: Omit<HeroCase, "never" | "perCall" | "per30" | "version" | "hash">[] = [
  { operation: "find_slots", tab: "Free times", app: "A tutoring site", ask: "When could this student take a 60-minute lesson next week?", result: `{ "slots": [\n  { "start": "2026-11-17T15:00:00.000Z",\n    "end":   "2026-11-17T16:00:00.000Z" },\n  { "start": "2026-11-19T09:00:00.000Z",\n    "end":   "2026-11-19T10:00:00.000Z" }\n] }`, allowedBy: "The person, in a consent window", byPerson: true },
  { operation: "rank_options", tab: "Ranking", app: "A travel app", ask: "Which of our eight weekend trips suit this person best?", result: `{ "ranking": [\n  "dolomites-hut",\n  "lisbon-food",\n  "spreewald-kayak"\n] }`, allowedBy: "The person, in a consent window", byPerson: true },
  { operation: "check", tab: "Yes or no", app: "A support agent", ask: "Can order NW-1001 be refunded?", result: `{ "answer": true,\n  "reason": "ok" }`, allowedBy: "The company's policy grant", byPerson: false },
  { operation: "aggregate", tab: "Totals", app: "A budgeting coach", ask: "Roughly how much does this person spend on groceries a month?", result: `{ "bucket": 3,\n  "from": 250,\n  "to": 350 }`, allowedBy: "The person, in a consent window", byPerson: true },
  { operation: "profile", tab: "Facts", app: "A travel assistant", ask: "What should I know before I plan this trip?", result: `{ "facts": {\n  "diet": "vegetarian",\n  "home-airport": "ber"\n} }`, allowedBy: "The person, fact by fact", byPerson: true },
];

const PLANS: { name: string; price: string; unit?: string; text: string }[] = [
  { name: "Open source", price: "€0", text: "Self-host everything." },
  { name: "Cloud Free", price: "€0", text: "For testing. Up to 25 users." },
  { name: "Cloud Build", price: "€79", unit: "per month", text: "250 users included, then €0.40 each. AI questions €0.01." },
  { name: "Cloud Scale", price: "€499", unit: "per month", text: "2,500 users included, then €0.20. Single sign-on, audit export." },
  { name: "Enterprise", price: "from €15k", unit: "per year", text: "Runs in your own infrastructure." },
  { name: "Design-partner pilot", price: "€6k to €12k", unit: "fixed", text: "8 weeks, your data, fixed price." },
];

export default function Home() {
  const cases: HeroCase[] = CASES.map((c) => {
    const k = CONTRACTS[c.operation];
    return { ...c, never: k.never_released, perCall: k.disclosure.max_bits_per_call, per30: k.disclosure.bits_per_30_days, version: k.version, hash: contractHash(c.operation) };
  });
  return (
    <Site bare active="/">
      <Reveal />
      <div className="d-shell">
        <section className="d-hero" aria-labelledby="top">
          <span className="d-new"><b>New</b>Works with AI agents</span>
          <h1 id="top">Share the answer,<br />not your <RotatingWord words={[{ text: "calendar", icon: "calendar", tone: "amber" }, { text: "bank account", icon: "bank", tone: "blue" }, { text: "documents", icon: "file", tone: "green" }, { text: "customer data", icon: "database", tone: "violet" }]} /></h1>
          <p className="d-sub">Apps ask Relay a question. They get the answer, not your data.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo" className="btn primary big">Try a live demo</Link>
            <Link href="#how" className="btn big">See how it works</Link>
          </div>
          <span className="small muted">Free and open source.</span>
        </section>

        <div className="d-tray d-hero-tray"><HeroScene count={5} /></div>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">One answer out. <span>Everything else stays in. Drag the line.</span></h2>
          <div className="d-tray d-flush"><Stream /></div>
        </section>

        <section className="d-sec" id="how" data-reveal="">
          <h2 className="d-two">How it works. <span>Three steps.</span></h2>
          <Steps />
        </section>

        <section className="d-sec">
          <h2 className="d-two" data-reveal="">You stay in control. <span>Try the buttons.</span></h2>
          <div className="d-bento" data-reveal="group">
            <div className="d-tile w2">
              <div className="d-tile-head"><h3>AI agents can ask, not read</h3><p>Off-list questions are refused.</p></div>
              <AgentTile />
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>A monthly limit</h3><p>Only so many answers per app.</p></div>
              <LimitTile />
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>Stop any time</h3><p>One switch.</p></div>
              <StopTile />
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>Every answer on record</h3><p>Live count from the demos.</p></div>
              <div className="d-mini"><LiveCount /></div>
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>Open source</h3><p>The rules are public.</p></div>
              <div className="d-mini"><Link href="/contracts" className="btn small">Read the contracts<Icon name="arrow" className="s" /></Link></div>
            </div>
          </div>
        </section>

        <section className="d-sec" id="business" data-reveal="">
          <h2 className="d-two">Who it&apos;s for. <span>Pick yours.</span></h2>
          <div className="d-who" data-reveal="group">
            <Link href="/demo/booking"><Icon name="person" /><h3>It&apos;s my data</h3><p>See what an app gets before you say yes.</p><span>Try it as a person<Icon name="arrow" className="s" /></span></Link>
            <Link href="/demo/support"><Icon name="database" /><h3>I run a business</h3><p>AI agents use customer data you never hand over.</p><span>See the support agent demo<Icon name="arrow" className="s" /></span></Link>
            <Link href="/docs"><Icon name="key" /><h3>I build apps</h3><p>One API call. One checked answer.</p><span>Read the quickstart<Icon name="arrow" className="s" /></span></Link>
          </div>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">What we promise. <span>And what we don&apos;t yet. <Link href="/trust">Details.</Link></span></h2>
          <div className="d-claims">
            <div>
              <h3>Today</h3>
              <ul className="marks muted">
                <li><Icon name="check" className="s ok" />Apps get answers, not your data</li>
                <li><Icon name="check" className="s ok" />A monthly limit per app</li>
                <li><Icon name="check" className="s ok" />Every answer recorded; stop any time</li>
              </ul>
            </div>
            <div>
              <h3>Not yet</h3>
              <ul className="marks muted">
                <li><Icon name="lock" className="s" />Relay itself can still read the data</li>
                <li><Icon name="lock" className="s" />No outside security review</li>
              </ul>
            </div>
            <div>
              <h3>Never</h3>
              <ul className="marks muted">
                <li><Icon name="x" className="s bad" />That an answer reveals nothing</li>
                <li><Icon name="x" className="s bad" />That two apps can&apos;t combine answers</li>
                <li><Icon name="x" className="s bad" />That your legal duties move to us</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">For developers. <span>One call, one checked answer.</span></h2>
          <div className="d-dev">
            <div className="stack l">
              <ul className="marks">
                <li><Icon name="check" className="s cool" /><span><b>Personal:</b> the person approves in a dialog.</span></li>
                <li><Icon name="check" className="s cool" /><span><b>Company:</b> you set the policy; agents get a token.</span></li>
                <li><Icon name="check" className="s cool" /><span><b>Sources:</b> calendars, documents, bank exports, Postgres, APIs.</span></li>
              </ul>
              <div className="row">
                <Link href="/docs" className="btn primary">Read the docs</Link>
                <Link href="/contracts" className="btn">See the contracts</Link>
                <Link href="/console" className="btn quiet">Open the console</Link>
              </div>
            </div>
            <HeroRecord cases={cases} />
          </div>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">Pricing. <span>Free to run yourself. Plans by agreement for now.</span></h2>
          <ul className="d-plans">
            {PLANS.map((p) => (
              <li key={p.name}>
                <h3>{p.name}</h3>
                <span className="muted">{p.text}</span>
                <span className="price">{p.price}{p.unit ? <span className="muted small"> {p.unit}</span> : null}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="d-end" data-reveal="">
          <h2>See it work in two minutes.</h2>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo" className="btn primary big">Try a live demo</Link>
            <Link href="/docs" className="btn big">Build with Relay</Link>
          </div>
        </section>
      </div>
    </Site>
  );
}
