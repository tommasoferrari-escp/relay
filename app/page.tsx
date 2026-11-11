import Link from "next/link";
import Image from "next/image";
import { CONTRACTS, contractHash } from "@/lib/contracts";
import { Site } from "./components/Site";
import { Icon, type IconName } from "./components/Icon";
import { HeroScene } from "./components/HeroScene";
import { HeroRecord, type HeroCase } from "./components/HeroRecord";
import { Stream } from "./components/Stream";
import { Reveal } from "./components/Reveal";
import { LiveCount } from "./components/LiveCount";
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

const EXAMPLES: { href: string; icon: IconName; who: string; question: string; answer: string }[] = [
  { href: "/demo/booking", icon: "calendar", who: "A tutoring site", question: "When are you free for a lesson?", answer: "Three free times. Not what fills the rest of your week." },
  { href: "/demo/trips", icon: "arrow", who: "A travel site", question: "Which of our trips would you enjoy most?", answer: "Its own top three, in order. No reasons, nothing from your notes." },
  { href: "/demo/coach", icon: "bank", who: "A budgeting coach", question: "How much do you spend on groceries?", answer: "A rough range. Never a single purchase or shop." },
  { href: "/demo/assistant", icon: "person", who: "An AI travel assistant", question: "What should I know before planning your trip?", answer: "Only the facts you ticked, like your diet and home airport." },
  { href: "/demo/support", icon: "database", who: "A shop's AI support agent", question: "Can this order be refunded?", answer: "Yes or no, with a reason. Never the customer's name, email or address." },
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
      <div className="shell">
        <section className="home-hero" aria-labelledby="top">
          <div className="home-hero-copy">
            <h1 id="top">Let AI use your data without handing it over.</h1>
            <p className="lede">Apps and AI assistants ask Relay a question. Relay looks at the data privately and sends back only the answer.</p>
            <div className="row">
              <Link href="/demo" className="btn primary big">Try a live demo</Link>
              <Link href="#how" className="btn big">See how it works</Link>
            </div>
            <p className="small muted">Open source and free to run yourself. <Link href="/trust">What we promise, and what we don&apos;t yet.</Link></p>
          </div>
          <HeroScene />
        </section>
      </div>

      <Stream />

      <div className="shell">
        <section className="section" aria-labelledby="problem">
          <div className="section-head">
            <h2 id="problem">Today, an app that needs one answer gets everything.</h2>
            <p className="lede">To suggest a lesson time, a tutoring site asks for your whole calendar. To give budgeting tips, an app reads every payment. AI agents make this worse: they ask for access to everything, keep copies, and can be tricked into passing it on.</p>
          </div>
          <div className="versus" data-reveal="group">
            <div className="versus-side without">
              <h3>Without Relay</h3>
              <p className="muted">The app gets access to your calendar, and with it:</p>
              <ul className="marks">
                <li><Icon name="x" className="s bad" />Every appointment title, for years</li>
                <li><Icon name="x" className="s bad" />Who you meet, and where</li>
                <li><Icon name="x" className="s bad" />Private notes in your events</li>
                <li><Icon name="x" className="s bad" />A copy it can keep on its own servers</li>
              </ul>
            </div>
            <div className="versus-side with">
              <h3>With Relay</h3>
              <p className="muted">The app gets one answer:</p>
              <p className="versus-answer">Tuesday 15:00 or Thursday 09:00</p>
              <ul className="marks">
                <li><Icon name="check" className="s ok" />Nothing else leaves your calendar</li>
                <li><Icon name="check" className="s ok" />You see every answer it ever got</li>
                <li><Icon name="check" className="s ok" />You can stop it at any time</li>
              </ul>
            </div>
          </div>
        </section>
      </div>

      <div className="paper home-paper" id="how">
        <div className="shell">
          <section aria-labelledby="how-title">
            <div className="section-head">
              <h2 id="how-title">How it works, in three steps</h2>
              <p className="lede">No account and nothing to install for the person.</p>
            </div>
            <ol className="steps3">
              <li data-reveal="">
                <div className="steps3-text">
                  <span className="steps3-n">1</span>
                  <h3>An app asks a question</h3>
                  <p>A booking site wants to know when you are free. Instead of asking for your calendar, it asks Relay that one question.</p>
                </div>
                <div className="steps3-ask" aria-hidden="true">
                  <span className="label">Luma Tutoring asks</span>
                  <p>&ldquo;When is this student free for a one-hour lesson next week?&rdquo;</p>
                </div>
              </li>
              <li data-reveal="">
                <div className="steps3-text">
                  <span className="steps3-n">2</span>
                  <h3>You approve it, in plain words</h3>
                  <p>A small Relay window shows what the app will get and what it will never see. You pick where the answer comes from and for how long.</p>
                </div>
                <figure className="shot shot-tall">
                  <Image src="/img/consent.png" alt="The Relay consent window: what the app will get, what it will never see, and an Allow button" width={480} height={760} />
                </figure>
              </li>
              <li data-reveal="">
                <div className="steps3-text">
                  <span className="steps3-n">3</span>
                  <h3>The app gets the answer. You keep the receipt.</h3>
                  <p>Relay checks the answer fits the rules before it leaves. You get a private page listing every answer the app received, with a button to stop it.</p>
                </div>
                <figure className="shot">
                  <Image src="/img/receipts.png" alt="The receipts page: every answer the app received, with buttons to revoke access" width={900} height={820} />
                </figure>
              </li>
            </ol>
          </section>
        </div>
      </div>

      <div className="shell">
        <section className="section" id="examples" aria-labelledby="examples-title">
          <div className="section-head split">
            <h2 id="examples-title">One question, one answer</h2>
            <p className="muted">Five small apps you can try right now. Each one talks to the real Relay, with sample data built in.</p>
          </div>
          <ul className="qa" data-reveal="group">
            {EXAMPLES.map((e) => (
              <li key={e.href}>
                <Link href={e.href} className="qa-row">
                  <span className="qa-who"><Icon name={e.icon} className="s" />{e.who}</span>
                  <span className="qa-q">&ldquo;{e.question}&rdquo;</span>
                  <span className="qa-a">{e.answer}</span>
                  <span className="qa-go">Try it<Icon name="arrow" className="s" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="section" id="business" aria-labelledby="who">
          <div className="section-head">
            <h2 id="who">Made for the people whose data it is, and the teams who need answers</h2>
          </div>
          <div className="audiences" data-reveal="group">
            <div className="audience">
              <Icon name="person" className="person" />
              <h3>For people</h3>
              <ul className="marks">
                <li><Icon name="check" className="s person" />See exactly what an app will learn before you say yes</li>
                <li><Icon name="check" className="s person" />Your records stay where they are</li>
                <li><Icon name="check" className="s person" />A private page with every answer, and a stop button</li>
                <li><Icon name="check" className="s person" />No account, nothing to install</li>
              </ul>
            </div>
            <div className="audience lead">
              <Icon name="database" className="cool" />
              <h3>For businesses</h3>
              <ul className="marks">
                <li><Icon name="check" className="s cool" />Let AI agents and partners use customer data without ever holding it</li>
                <li><Icon name="check" className="s cool" />Pass privacy and security reviews with a short public list of what can be asked</li>
                <li><Icon name="check" className="s cool" />A sealed record of every answer, ready for an audit</li>
                <li><Icon name="check" className="s cool" />Start with an 8-week pilot on one real use case</li>
              </ul>
              <Link href="/demo/support" className="btn">See the support agent demo</Link>
            </div>
            <div className="audience">
              <Icon name="key" />
              <h3>For developers</h3>
              <ul className="marks">
                <li><Icon name="check" className="s" />One API call, one checked result</li>
                <li><Icon name="check" className="s" />A browser button for the approval window</li>
                <li><Icon name="check" className="s" />A tool server for AI agents (MCP)</li>
                <li><Icon name="check" className="s" />Open source, self-host or use our cloud</li>
              </ul>
              <Link href="/docs" className="btn">Read the docs</Link>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="promise">
          <div className="section-head split">
            <h2 id="promise">What we promise, and what we don&apos;t yet</h2>
            <p className="muted">Honest limits matter more than big claims. The <Link href="/trust">trust page</Link> has the full detail.</p>
          </div>
          <div className="panels c3" data-reveal="">
            <div className="stack">
              <h3>Today</h3>
              <ul className="marks muted">
                <li><Icon name="check" className="s ok" /><span><b>Apps get answers, not your data.</b> Each answer has a fixed, public shape.</span></li>
                <li><Icon name="check" className="s ok" /><span><b>There is a limit</b> on how much any app can learn about you in a month.</span></li>
                <li><Icon name="check" className="s ok" /><span><b>Every answer is recorded</b> and you can stop an app at any time.</span></li>
                <li><Icon name="check" className="s ok" /><span><b>The code is open</b> for anyone to check.</span></li>
              </ul>
            </div>
            <div className="stack">
              <h3>Not yet</h3>
              <ul className="marks muted">
                <li><Icon name="lock" className="s" />Relay itself can technically read the data it works on. Sealed servers that prevent this are planned, not built.</li>
                <li><Icon name="lock" className="s" />No outside security review has been done yet.</li>
              </ul>
            </div>
            <div className="stack deep">
              <h3>Never</h3>
              <ul className="marks muted">
                <li><Icon name="x" className="s bad" />That an answer reveals nothing. Every answer reveals a little; the limit caps how much.</li>
                <li><Icon name="x" className="s bad" />That two apps cannot combine what they learned.</li>
                <li><Icon name="x" className="s bad" />That your data protection duties move to Relay. They stay with you.</li>
              </ul>
            </div>
          </div>
          <p className="small muted" style={{ marginTop: "var(--space-md)" }}>User data is never sold and never used to train AI.</p>
        </section>
      </div>

      <div className="band">
        <div className="shell">
          <section aria-labelledby="dev">
            <div className="section-head split">
              <h2 id="dev">For developers: five questions, each with fixed rules</h2>
              <p className="muted">Each answer is checked against a public contract before it leaves, and counts against a monthly limit. Pick one to see exactly what crosses.</p>
            </div>
            <div className="cols lead" data-reveal="">
              <div className="stack l">
                <ul className="marks">
                  <li><Icon name="check" className="s cool" /><span><b>Personal mode:</b> the person approves in a consent window opened by a small browser script.</span></li>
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
        </div>
      </div>

      <div className="shell">
        <section className="section" aria-labelledby="pricing">
          <div className="section-head split">
            <h2 id="pricing">Free to run yourself, paid when we run it for you</h2>
            <p className="muted">Billing is not built into this version. Plans are set by agreement.</p>
          </div>
          <ul className="ruled split three" data-reveal="group">
            {PLANS.map((p) => (
              <li key={p.name}>
                <h3>{p.name}</h3>
                <span className="muted">{p.text}</span>
                <span className="price">{p.price}{p.unit ? <span className="muted small"> {p.unit}</span> : null}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="section home-close" aria-labelledby="start">
          <h2 id="start">See it work in two minutes</h2>
          <p className="lede">Pick a demo, approve a question with sample data, and watch what crosses and what stays behind.</p>
          <p className="muted"><LiveCount /></p>
          <div className="row">
            <Link href="/demo" className="btn primary big">Try a live demo</Link>
            <Link href="/docs" className="btn big">Build with Relay</Link>
          </div>
        </section>
      </div>
    </Site>
  );
}
