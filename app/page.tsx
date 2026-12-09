import Link from "next/link";
import { CONTRACTS, contractHash } from "@/lib/contracts";
import { Site } from "./components/Site";
import { Icon } from "./components/Icon";
import { HeroScene } from "./components/HeroScene";
import { HeroRecord, type HeroCase } from "./components/HeroRecord";
import { Stream } from "./components/Stream";
import { Reveal } from "./components/Reveal";
import { LiveCount } from "./components/LiveCount";
import { Logo } from "./components/Logo";
import { AgentTile, LimitTile, Steps, StopTile } from "./components/home/widgets";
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
          <span className="d-new"><b>New</b>For AI tools on your company&apos;s data</span>
          <h1 id="top">Only <mark>relay</mark> the<br />necessary data</h1>
          <p className="d-sub">Your AI tools get enough to do the job. The records stay inside.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/demo/ai" className="btn primary big">Try the live demo</Link>
            <Link href="#how" className="btn big">See how it works</Link>
          </div>
          <div className="d-logos">
            <span className="small muted">Connect the AI tool you choose, over MCP</span>
            <ul>
              <li><Logo name="claude" label /></li>
              <li><Logo name="openai" label /></li>
              <li><Logo name="grok" label /></li>
              <li><Logo name="googlegemini" label /></li>
              <li><Logo name="mistralai" label /></li>
              <li><Logo name="cursor" label /></li>
            </ul>
          </div>
        </section>

        <div className="d-tray d-hero-tray"><HeroScene count={5} /></div>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">Too much access. <span>Too little control.</span></h2>
          <div className="d-claims">
            <div><Icon name="alert" /><h3>Security risk</h3><p className="muted">To answer one question, an AI tool reads whole records. Nobody knows where they end up.</p></div>
            <div><Icon name="file" /><h3>Compliance risk</h3><p className="muted">The company cannot prove what was shared.</p></div>
            <div><Icon name="refresh" /><h3>Operational risk</h3><p className="muted">Every new AI tool needs another connection and another set-up.</p></div>
          </div>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">Relay checks what leaves. <span>Drag the line.</span></h2>
          <div className="d-tray d-flush"><Stream /></div>
          <ul className="d-checks">
            <li><Icon name="person" className="s" />Who is asking</li>
            <li><Icon name="key" className="s" />Are they allowed</li>
            <li><Icon name="check" className="s" />What the AI tool needs</li>
          </ul>
        </section>

        <section className="d-sec" id="how" data-reveal="">
          <h2 className="d-two">From question to answer. <span>Three steps.</span></h2>
          <Steps />
          <div className="d-logos left">
            <span className="small muted">Connect your sources once</span>
            <ul>
              <li><Logo name="stripe" label /></li>
              <li><Logo name="hubspot" label /></li>
              <li><Logo name="shopify" label /></li>
              <li><Logo name="personio" label /></li>
              <li><Logo name="postgresql" label /></li>
              <li><Logo name="modelcontextprotocol" label /></li>
            </ul>
            <span className="small muted">Names on this page are examples, not partners. No connector has run with a real company account yet.</span>
          </div>
        </section>

        <section className="d-sec" id="proof" data-reveal="">
          <h2 className="d-two">Less data, same job. <span>Measured on our sample data.</span></h2>
          <dl className="d-proof">
            <div><dt>86%</dt><dd>less data per request</dd></div>
            <div><dt>0</dt><dd>personal fields reached the AI tool</dd></div>
            <div><dt>24 of 24</dt><dd>of our own attack tests pass</dd></div>
          </dl>
          <p className="small muted">Our own tests, 7 December 2026, against handing the AI tool the full record. Not a customer result. <Link href="/trust">See the limits.</Link></p>
        </section>

        <section className="d-sec">
          <h2 className="d-two" data-reveal="">One place decides. <span>Try the buttons.</span></h2>
          <div className="d-bento" data-reveal="group">
            <div className="d-tile w2">
              <div className="d-tile-head"><h3>AI tools can ask, not read</h3><p>Off-list questions are refused.</p></div>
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
          <h2 className="d-two">One layer, many uses. <span>Pick yours.</span></h2>
          <div className="d-who" data-reveal="group">
            <Link href="/demo/ai"><Icon name="database" /><h3>AI tools on company data</h3><p>Your AI tools work without reading your records.</p><span>See the demo<Icon name="arrow" className="s" /></span></Link>
            <Link href="/use-cases#people"><Icon name="person" /><h3>Apps that ask people</h3><p>Renting, loans, insurance, booking. The person approves.</p><span>See the four demos<Icon name="arrow" className="s" /></span></Link>
            <Link href="/docs"><Icon name="key" /><h3>I build on Relay</h3><p>One address and token over MCP, or the API.</p><span>Read the quickstart<Icon name="arrow" className="s" /></span></Link>
          </div>
        </section>

        <section className="d-sec" data-reveal="">
          <h2 className="d-two">What we promise. <span>And what we don&apos;t yet. <Link href="/trust">Details.</Link></span></h2>
          <div className="d-claims">
            <div>
              <h3>Today</h3>
              <ul className="marks muted">
                <li><Icon name="check" className="s ok" />AI tools get answers, not records</li>
                <li><Icon name="check" className="s ok" />A monthly limit per AI tool</li>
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
                <li><Icon name="x" className="s bad" />That two tools can&apos;t combine answers</li>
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
          <h2 className="d-two">Three plans. <span>Planned prices. Nobody pays yet.</span></h2>
          <ul className="d-plans">
            <li><h3>Pay as you go</h3><span className="muted">First 100 requests free every month.</span><span className="price">€0.10 a request</span></li>
            <li><h3>Business</h3><span className="muted">10,000 requests included, then €0.04 each.</span><span className="price">€499 a month</span></li>
            <li><h3>Enterprise</h3><span className="muted">Free 8-week pilot, then a yearly contract.</span><span className="price">From €18,000 a year</span></li>
          </ul>
          <p className="small muted">Billing is not built yet. The code stays open source.</p>
        </section>

        <section className="d-end" data-reveal="">
          <h2>Putting AI on your company&apos;s data?</h2>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link href="/join" className="btn primary big">Join the waiting list</Link>
            <Link href="/demo/ai" className="btn big">Try the live demo</Link>
          </div>
        </section>
      </div>
    </Site>
  );
}
