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
import { Lasting } from "./components/home/Lasting";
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
  { name: "Open source", price: "€0", text: "Run the whole thing yourself, under AGPL-3.0." },
  { name: "Cloud Free", price: "€0", text: "A sandbox for building and testing. Up to 25 connected users." },
  { name: "Cloud Build", price: "€79", unit: "per month", text: "250 active connected users included, then €0.40 each. AI operations €0.01 each." },
  { name: "Cloud Scale", price: "€499", unit: "per month", text: "2,500 active connected users included, then €0.20 each. Audit export, single sign-on and an uptime commitment." },
  { name: "Enterprise", price: "from €15k", unit: "per year", text: "A commercial licence. Relay runs in your own infrastructure." },
  { name: "Design-partner pilot", price: "€6k to €12k", unit: "fixed", text: "A fixed price for an 8-week pilot with your own data and use case." },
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
          <p className="d-sub">Apps and AI assistants ask Relay a question. Relay looks at the data privately and sends back only the answer.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo" className="btn primary big">Try a live demo</Link>
            <Link href="#how" className="btn big">See how it works</Link>
          </div>
          <span className="small muted">Free and open source. No account needed to try.</span>
        </section>

        <div className="d-tray d-hero-tray"><HeroScene count={5} /></div>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">Today, an app that needs one answer gets everything. <span>Relay gives it the answer and keeps the rest private. Drag the line to see the difference.</span></h2>
          <div className="d-tray d-flush"><Stream /></div>
        </section>

        <section className="d-sec" id="how" data-reveal="">
          <h2 className="d-two">Sharing your data used to mean handing it all over. <span>Now it&apos;s one question.</span></h2>
          <Steps />
        </section>

        <section className="d-sec">
          <h2 className="d-two" data-reveal="">You stay in control. <span>Not as a promise. As a button.</span></h2>
          <div className="d-bento" data-reveal="group">
            <div className="d-tile w2">
              <div className="d-tile-head"><h3>AI agents can ask. They can&apos;t read.</h3><p>An agent gets yes or no. Anything off the list is refused.</p></div>
              <AgentTile />
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>A limit on what any app can learn</h3><p>Each app gets only so many answers a month.</p></div>
              <LimitTile />
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>Stop any time</h3><p>One switch. The app gets nothing more.</p></div>
              <StopTile />
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>Every answer on record</h3><p>Counted live from the demo apps.</p></div>
              <div className="d-mini"><LiveCount /></div>
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>Open source</h3><p>The rules for every answer are public. Anyone can check them.</p></div>
              <div className="d-mini"><Link href="/contracts" className="btn small">Read the contracts<Icon name="arrow" className="s" /></Link></div>
            </div>
          </div>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">Connect once. Answer for months. <span>One approval covers every later question, until the person stops it. <Link href="/use-cases">See fifteen uses.</Link></span></h2>
          <div className="d-tray"><Lasting /></div>
        </section>

        <section className="d-sec" id="business" data-reveal="">
          <h2 className="d-two">Made for three kinds of people. <span>Pick yours.</span></h2>
          <div className="d-who" data-reveal="group">
            <Link href="/demo/booking"><Icon name="person" /><h3>It&apos;s my data</h3><p>See what an app gets before you say yes. No account, nothing to install.</p><span>Try it as a person<Icon name="arrow" className="s" /></span></Link>
            <Link href="/demo/support"><Icon name="database" /><h3>I run a business</h3><p>Let AI agents and partners work with customer data you never hand over. Start with an 8-week pilot.</p><span>See the support agent demo<Icon name="arrow" className="s" /></span></Link>
            <Link href="/docs"><Icon name="key" /><h3>I build apps</h3><p>One API call, one checked answer, nothing to store. Works with AI agents over MCP.</p><span>Read the quickstart<Icon name="arrow" className="s" /></span></Link>
          </div>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">What we promise. <span>And what we don&apos;t yet. The <Link href="/trust">trust page</Link> has the detail.</span></h2>
          <div className="d-claims">
            <div>
              <h3>Today</h3>
              <ul className="marks muted">
                <li><Icon name="check" className="s ok" /><span><b>Apps get answers, not your data.</b> Each answer has a fixed, public shape.</span></li>
                <li><Icon name="check" className="s ok" /><span><b>There is a limit</b> on how much any app can learn about you in a month.</span></li>
                <li><Icon name="check" className="s ok" /><span><b>Every answer is recorded</b> and you can stop an app at any time.</span></li>
                <li><Icon name="check" className="s ok" /><span><b>The code is open</b> for anyone to check.</span></li>
              </ul>
            </div>
            <div>
              <h3>Not yet</h3>
              <ul className="marks muted">
                <li><Icon name="lock" className="s" />Relay itself can technically read the data it works on. Sealed servers that prevent this are planned, not built.</li>
                <li><Icon name="lock" className="s" />No outside security review has been done yet.</li>
              </ul>
            </div>
            <div>
              <h3>Never</h3>
              <ul className="marks muted">
                <li><Icon name="x" className="s bad" />That an answer reveals nothing. Every answer reveals a little; the limit caps how much.</li>
                <li><Icon name="x" className="s bad" />That two apps cannot combine what they learned.</li>
                <li><Icon name="x" className="s bad" />That your data protection duties move to Relay. They stay with you.</li>
              </ul>
            </div>
          </div>
          <p className="small muted">User data is never sold and never used to train AI.</p>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">For developers. <span>Five questions, each checked against public rules before the answer leaves.</span></h2>
          <div className="d-dev">
            <div className="stack l">
              <ul className="marks">
                <li><Icon name="check" className="s cool" /><span><b>Personal mode:</b> the person approves in a window opened by a small browser script.</span></li>
                <li><Icon name="check" className="s cool" /><span><b>Company mode:</b> your company sets the policy and gives an agent a token for the tool server.</span></li>
                <li><Icon name="check" className="s cool" /><span><b>Sources:</b> calendars, documents, bank exports, a Postgres database or an internal API.</span></li>
                <li><Icon name="check" className="s cool" /><span><b>Audit:</b> a sealed, chained log, with a receipt for every answer.</span></li>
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
          <h2 className="d-two">Free to run yourself. <span>Paid when we run it for you. Billing is not built into this version; plans are set by agreement.</span></h2>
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
