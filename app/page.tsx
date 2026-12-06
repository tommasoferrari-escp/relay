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
  { operation: "rank_options", tab: "Ranking", app: "A comparison site", ask: "Which of our eight tariffs fit this person best?", result: `{ "ranking": [\n  "dental-plus",\n  "physio-flex",\n  "vision-basic"\n] }`, allowedBy: "The person, in a consent window", byPerson: true },
  { operation: "check", tab: "Yes or no", app: "A support agent", ask: "Can order NW-1001 be refunded?", result: `{ "answer": true,\n  "reason": "ok" }`, allowedBy: "The company's policy grant", byPerson: false },
  { operation: "aggregate", tab: "Totals", app: "A rental site", ask: "Roughly what is this person's monthly income?", result: `{ "bucket": 4,\n  "from": 2700,\n  "to": 3000 }`, allowedBy: "The person, in a consent window", byPerson: true },
  { operation: "profile", tab: "Facts", app: "A loan broker", ask: "Does this borrower pre-qualify?", result: `{ "facts": {\n  "employment": "permanent",\n  "existing-loans": "one"\n} }`, allowedBy: "The person, fact by fact", byPerson: true },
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
          <span className="d-new"><b>New</b>One hub for your AI agents</span>
          <h1 id="top">Agents get answers,<br />not your <RotatingWord words={[{ text: "customer data", icon: "database", tone: "amber" }, { text: "CRM", icon: "person", tone: "blue" }, { text: "payroll", icon: "file", tone: "green" }, { text: "order history", icon: "calendar", tone: "violet" }]} /></h1>
          <p className="d-sub">Connect your tools once and decide what each AI agent may learn.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo/support" className="btn primary big">Try the agent demo</Link>
            <Link href="#how" className="btn big">See how it works</Link>
          </div>
          <span className="small muted">Free and open source. An early version.</span>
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
          <h2 className="d-two" data-reveal="">One place decides. <span>Try the buttons.</span></h2>
          <div className="d-bento" data-reveal="group">
            <div className="d-tile w2">
              <div className="d-tile-head"><h3>AI agents can ask, not read</h3><p>Off-list questions are refused.</p></div>
              <AgentTile />
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>A monthly limit</h3><p>Only so many answers per agent.</p></div>
              <LimitTile />
            </div>
            <div className="d-tile">
              <div className="d-tile-head"><h3>Stop any agent</h3><p>One switch.</p></div>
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
            <Link href="/demo/support"><Icon name="database" /><h3>I run operations or IT</h3><p>Your agents work without reading your records.</p><span>See the agent demo<Icon name="arrow" className="s" /></span></Link>
            <Link href="/docs"><Icon name="key" /><h3>I build agents</h3><p>One address and token over MCP.</p><span>Read the quickstart<Icon name="arrow" className="s" /></span></Link>
            <Link href="/use-cases#people"><Icon name="person" /><h3>It&apos;s my own data</h3><p>Approve each app yourself, and stop any time.</p><span>Try it as a person<Icon name="arrow" className="s" /></span></Link>
          </div>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">What we promise. <span>And what we don&apos;t yet. <Link href="/trust">Details.</Link></span></h2>
          <div className="d-claims">
            <div>
              <h3>Today</h3>
              <ul className="marks muted">
                <li><Icon name="check" className="s ok" />Agents get answers, not your records</li>
                <li><Icon name="check" className="s ok" />A monthly limit per agent</li>
                <li><Icon name="check" className="s ok" />Every answer logged; stop any time</li>
              </ul>
            </div>
            <div>
              <h3>Not yet</h3>
              <ul className="marks muted">
                <li><Icon name="lock" className="s" />Relay itself can still read the data</li>
                <li><Icon name="lock" className="s" />No outside security review</li>
                <li><Icon name="lock" className="s" />No customer has tried it yet</li>
              </ul>
            </div>
            <div>
              <h3>Never</h3>
              <ul className="marks muted">
                <li><Icon name="x" className="s bad" />That an answer reveals nothing</li>
                <li><Icon name="x" className="s bad" />That two agents can&apos;t combine answers</li>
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
                <li><Icon name="check" className="s cool" /><span><b>Company:</b> you set the policy; agents get a token.</span></li>
                <li><Icon name="check" className="s cool" /><span><b>Sources:</b> Postgres, REST APIs, MCP servers, 50 listed tools.</span></li>
                <li><Icon name="check" className="s cool" /><span><b>Personal:</b> the person approves in a dialog.</span></li>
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
          <h2 className="d-two">Pricing. <span>Free to run yourself. Hosted prices are not set.</span></h2>
          <ul className="d-plans">
            <li><h3>Open source</h3><span className="muted">Self-host everything.</span><span className="price">€0</span></li>
            <li><h3>Hosted</h3><span className="muted">One monthly plan per company, by tools and agents.</span><span className="muted">Not set yet</span></li>
          </ul>
          <p className="small muted">Billing is not built.</p>
        </section>

        <section className="d-end" data-reveal="">
          <h2>See it work in two minutes.</h2>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo/support" className="btn primary big">Try the agent demo</Link>
            <Link href="/docs" className="btn big">Connect an agent</Link>
          </div>
        </section>
      </div>
    </Site>
  );
}
