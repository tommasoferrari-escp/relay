import Link from "next/link";
import { CONTRACTS, contractHash } from "@/lib/contracts";
import { Site } from "./components/Site";
import { Icon } from "./components/Icon";
import { HeroRecord, type HeroCase } from "./components/HeroRecord";

/** The five operations as the hero shows them. Results are examples in the exact shape each contract allows; limits and fingerprints are read from the contracts. */
const CASES: Omit<HeroCase, "never" | "perCall" | "per30" | "version" | "hash">[] = [
  { operation: "find_slots", tab: "Free times", app: "A tutoring site", ask: "When could this student take a 60-minute lesson next week?", result: `{ "slots": [\n  { "start": "2026-11-17T15:00:00.000Z",\n    "end":   "2026-11-17T16:00:00.000Z" },\n  { "start": "2026-11-19T09:00:00.000Z",\n    "end":   "2026-11-19T10:00:00.000Z" }\n] }`, allowedBy: "The person, in a consent window", byPerson: true },
  { operation: "rank_options", tab: "Ranking", app: "A travel app", ask: "Which of our eight weekend trips suit this person best?", result: `{ "ranking": [\n  "dolomites-hut",\n  "lisbon-food",\n  "spreewald-kayak"\n] }`, allowedBy: "The person, in a consent window", byPerson: true },
  { operation: "check", tab: "Yes or no", app: "A support agent", ask: "Can order NW-1001 be refunded?", result: `{ "answer": true,\n  "reason": "ok" }`, allowedBy: "The company's policy grant", byPerson: false },
  { operation: "aggregate", tab: "Totals", app: "A budgeting coach", ask: "Roughly how much does this person spend on groceries a month?", result: `{ "bucket": 3,\n  "from": 250,\n  "to": 350 }`, allowedBy: "The person, in a consent window", byPerson: true },
  { operation: "profile", tab: "Facts", app: "A travel assistant", ask: "What should I know before I plan this trip?", result: `{ "facts": {\n  "diet": "vegetarian",\n  "home-airport": "ber"\n} }`, allowedBy: "The person, fact by fact", byPerson: true },
];

const OPERATIONS: { op: string; example: string; released: string; mode: string }[] = [
  { op: "find_slots", example: "A tutoring site offers lesson times that fit the student's calendar.", released: "Up to 3 free time slots, each a start and an end.", mode: "Personal" },
  { op: "rank_options", example: "A travel app orders its own eight weekend trips by how well they suit one person.", released: "The top 1 to 3 option IDs. No scores, no reasons, no text.", mode: "Personal" },
  { op: "check", example: "A support agent asks whether order NW-1001 can be refunded.", released: "Yes or no, plus one reason code from a registered list.", mode: "Company" },
  { op: "aggregate", example: "A budgeting coach learns that grocery spend is between 250 and 350 a month.", released: "One registered total as a coarse range.", mode: "Personal and company" },
  { op: "profile", example: "A travel assistant learns diet and home airport.", released: "Only the facts the person reviewed and ticked, each one a choice from a registered list.", mode: "Personal" },
];

const DEMOS: { href: string; name: string; op: string; text: string }[] = [
  { href: "/demo/booking", name: "Book a lesson", op: "find_slots", text: "Luma Tutoring proposes three lesson times. It never sees what is in the calendar." },
  { href: "/demo/trips", name: "Pick a weekend trip", op: "rank_options", text: "Weekender orders its own trips for one person. It gets three IDs and no explanation." },
  { href: "/demo/coach", name: "Coach a budget", op: "aggregate", text: "Pennywise gives advice from spending ranges. It never sees a transaction or a merchant." },
  { href: "/demo/assistant", name: "Brief a travel assistant", op: "profile", text: "Fernweh Assistant receives the facts a person ticked, and nothing they left unticked." },
  { href: "/demo/support", name: "Answer a support case", op: "check", text: "The Northwind support agent asks whether an order is refundable. The customer record stays with the company." },
];

const PLANS: { name: string; price: string; unit?: string; text: string }[] = [
  { name: "Open source", price: "€0", text: "Self-host the full engine under AGPL-3.0." },
  { name: "Cloud Free", price: "€0", text: "A sandbox for building and testing. Up to 25 connected users." },
  { name: "Cloud Build", price: "€79", unit: "per month", text: "250 active connected users included, then €0.40 each. AI operations €0.01 each." },
  { name: "Cloud Scale", price: "€499", unit: "per month", text: "2,500 active connected users included, then €0.20 each. Audit export, single sign-on and an uptime commitment." },
  { name: "Enterprise", price: "from €15k", unit: "per year", text: "A commercial licence. Relay runs in your own infrastructure." },
  { name: "Design-partner pilot", price: "€6k to €12k", unit: "fixed", text: "A fixed price for an 8-week pilot." },
];

export default function Home() {
  const cases: HeroCase[] = CASES.map((c) => {
    const k = CONTRACTS[c.operation];
    return { ...c, never: k.never_released, perCall: k.disclosure.max_bits_per_call, per30: k.disclosure.bits_per_30_days, version: k.version, hash: contractHash(c.operation) };
  });
  return (
    <Site bare>
      <div className="shell">
        <section className="hero" aria-labelledby="top">
          <div className="hero-copy">
            <h1 id="top">Give AI agents answers, not access.</h1>
            <p className="lede">Apps and agents ask Relay a registered question about personal data and get back only a checked result.</p>
            <div className="row">
              <Link href="/demo" className="btn primary">Try the demos</Link>
              <Link href="/docs" className="btn">Read the docs</Link>
            </div>
            <p className="small muted">
              Open code: AGPL-3.0 core, Apache-2.0 browser SDK. This is a first version without an outside security review. <Link href="/trust">Read the limits.</Link>
            </p>
          </div>
          <HeroRecord cases={cases} />
        </section>

        <section className="section" aria-labelledby="how">
          <div className="section-head split">
            <h2 id="how">One boundary between the data and whoever asks</h2>
            <p className="muted">Relay checks the grant, fetches only what the operation needs, computes privately, and releases a result only if it fits a fixed public contract and a disclosure budget. The records stay behind the boundary.</p>
          </div>
          <div className="pipeline">
            <div>
              <h3>Where the data lives</h3>
              <ul className="marks muted">
                <li><Icon name="calendar" className="s" />A person&apos;s calendar</li>
                <li><Icon name="file" className="s" />Their documents and notes</li>
                <li><Icon name="bank" className="s" />Their bank export</li>
                <li><Icon name="database" className="s" />A company&apos;s database</li>
                <li><Icon name="key" className="s" />A company&apos;s internal API</li>
              </ul>
            </div>
            <div className="inside">
              <h3>Relay</h3>
              <ol className="gates">
                <li><b>Check</b>The grant must be valid and the request must fit the contract.</li>
                <li><b>Budget</b>The disclosure budget is charged before any data is read.</li>
                <li><b>Fetch</b>Read only what this operation needs.</li>
                <li><b>Compute</b>Rules, or an isolated AI model with no tools.</li>
                <li><b>Release</b>The result must match the contract, or nothing leaves.</li>
                <li><b>Record</b>Every release and every refusal goes to the audit log, with a receipt.</li>
              </ol>
            </div>
            <div>
              <h3>Who gets results</h3>
              <ul className="marks muted">
                <li><Icon name="arrow" className="s cool" />Your app, over the REST API</li>
                <li><Icon name="arrow" className="s cool" />Your AI agent, over MCP</li>
                <li><Icon name="arrow" className="s cool" />Vendors and your customers&apos; assistants</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="why">
          <div className="section-head">
            <h2 id="why">For teams shipping an agent that touches personal data</h2>
          </div>
          <ul className="ruled split">
            <li>
              <h3>The agent can ask. It cannot read.</h3>
              <p className="muted">An agent holds a token for one grant. It can call the operations in that grant and gets results in a fixed shape. A prompt that tricks the agent still reaches only those results.</p>
            </li>
            <li>
              <h3>A short list to assess</h3>
              <p className="muted">Your app never holds raw data, tokens or credentials. A privacy or security reviewer looks at a few public contracts, each with a fixed output and a stated limit on what it can reveal.</p>
            </li>
            <li>
              <h3>A record of every operation</h3>
              <p className="muted">Each result comes with a receipt from a hash-chained log. In personal mode the person gets a private page that lists every operation and lets them revoke access.</p>
            </li>
          </ul>
        </section>

        <section className="section" aria-labelledby="ops">
          <div className="section-head split">
            <h2 id="ops">Five operations, each held to a public contract</h2>
            <p className="muted">The exact inputs, outputs and limits are in the <Link href="/contracts">contract catalogue</Link>.</p>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Operation</th><th>Example</th><th>What is released</th><th>Mode</th></tr></thead>
              <tbody>
                {OPERATIONS.map((o) => (
                  <tr key={o.op}>
                    <td><Link href={`/contracts#${o.op}`}><code>{o.op}</code></Link></td>
                    <td className="muted">{o.example}</td>
                    <td>{o.released}</td>
                    <td className="muted">{o.mode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="section" aria-labelledby="modes">
          <div className="section-head">
            <h2 id="modes">A person approves, or a company sets the policy</h2>
          </div>
          <div className="panels c2">
            <div className="stack">
              <h3>Personal mode</h3>
              <p><b className="person">A person approves each app in a consent window.</b> They need no Relay account.</p>
              <ul className="marks muted">
                <li><Icon name="check" className="s person" />The window shows what the app gets and what it never sees, in the words of the contract.</li>
                <li><Icon name="check" className="s person" />The person connects a source: a calendar, documents or a bank export.</li>
                <li><Icon name="check" className="s person" />They choose how long access lasts: 1, 7, 30 or 90 days.</li>
                <li><Icon name="check" className="s person" />They get a private receipts page that shows every operation and lets them revoke.</li>
              </ul>
            </div>
            <div className="stack">
              <h3>Company mode</h3>
              <p><b>A company puts data it already holds behind the same boundary.</b> It sets the policy itself.</p>
              <ul className="marks muted">
                <li><Icon name="check" className="s cool" />The company connects a database (read-only queries) or an internal API.</li>
                <li><Icon name="check" className="s cool" />It registers the yes/no checks and totals that may be asked.</li>
                <li><Icon name="check" className="s cool" />It creates a policy grant and hands an agent a token bound to that grant.</li>
                <li><Icon name="check" className="s cool" />AI agents, vendors and customers&apos; assistants get results. The records stay with the company.</li>
              </ul>
            </div>
          </div>
        </section>
      </div>

      <div className="band">
        <div className="shell">
          <section aria-labelledby="demos">
            <div className="section-head split">
              <h2 id="demos">Five live demos</h2>
              <p className="muted">Each demo is a small app that talks to Relay over the same public API you would use. Sample data is built in, so you do not need to connect anything real.</p>
            </div>
            <ul className="ruled">
              {DEMOS.map((d) => (
                <li key={d.href}>
                  <Link href={d.href} className="rowlink">
                    <h3>{d.name}</h3>
                    <span className="muted">{d.text}</span>
                    <span className="measured instrument">{d.op}</span>
                    <Icon name="arrow" className="s" />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="small muted" style={{ marginTop: "var(--space-md)" }}><Link href="/demo">See the full list</Link> if you want to walk through all five.</p>
          </section>
        </div>
      </div>

      <div className="shell">
        <section className="section" aria-labelledby="claims">
          <div className="section-head split">
            <h2 id="claims">What we claim and what we do not</h2>
            <p className="muted">The <Link href="/trust">trust page</Link> shows what is stored, how the limits work and what is still missing.</p>
          </div>
          <div className="panels c3">
            <div className="stack">
              <h3>Today</h3>
              <ul className="marks muted">
                <li><Icon name="check" className="s ok" /><span><b>Answers, not access.</b> Apps and agents receive results in a fixed shape.</span></li>
                <li><Icon name="check" className="s ok" /><span><b>Bounded disclosure.</b> Each app can learn only this much, per person, per 30 days. The numbers are in the public contracts and apply to each approval.</span></li>
                <li><Icon name="check" className="s ok" /><span><b>You never hold raw data, tokens or credentials.</b></span></li>
                <li><Icon name="check" className="s ok" /><span><b>Open code</b>, a hash-chained log, receipts, and revoke.</span></li>
              </ul>
            </div>
            <div className="stack">
              <h3>Only after attested servers</h3>
              <ul className="marks muted">
                <li><Icon name="lock" className="s" />That nobody who operates Relay can read the data. Today Relay itself can technically read tokens and data.</li>
                <li><Icon name="lock" className="s" />That the server runs exactly the published code. Today you can compare a source fingerprint, which does not prove what a server runs.</li>
                <li><Icon name="lock" className="s" />Attested servers are planned. They are not built.</li>
              </ul>
            </div>
            <div className="stack deep">
              <h3>Never</h3>
              <ul className="marks muted">
                <li><Icon name="x" className="s bad" />That nothing is revealed. Every answer reveals a little, and the budget limits how much.</li>
                <li><Icon name="x" className="s bad" />That hidden instructions in data have no effect. They can still nudge a ranking inside the allowed outputs.</li>
                <li><Icon name="x" className="s bad" />That results cannot be combined. Two apps that pool their results can learn more than either alone.</li>
                <li><Icon name="x" className="s bad" />That data protection law stops applying to you, or that your responsibility moves to Relay.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="pricing">
          <div className="section-head split">
            <h2 id="pricing">Free to self-host, paid when we run it for you</h2>
            <p className="muted">Billing is not built into this version. Plans are set by agreement.</p>
          </div>
          <ul className="ruled split three">
            {PLANS.map((p) => (
              <li key={p.name}>
                <h3>{p.name}</h3>
                <span className="muted">{p.text}</span>
                <span className="price">{p.price}{p.unit ? <span className="muted small"> {p.unit}</span> : null}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="section closing" aria-labelledby="start" style={{ marginBottom: "var(--section-gap-s)" }}>
          <h2 id="start">Start with one operation</h2>
          <p className="lede">Create an app in the console, open the consent window from your page, and run your first operation from your server.</p>
          <div className="row">
            <Link href="/console" className="btn primary">Open the console</Link>
            <Link href="/contracts" className="btn">Browse the contracts</Link>
          </div>
        </section>
      </div>
    </Site>
  );
}
