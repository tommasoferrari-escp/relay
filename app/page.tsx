import Link from "next/link";
import { Site } from "./components/Site";
import "./public-pages.css";

const Arrow = () => (
  <div className="flow-arrow" aria-hidden="true">
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 14h19M16 7l7 7-7 7" />
    </svg>
  </div>
);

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

export default function Home() {
  return (
    <Site>
      <p className="eyebrow">Open-source boundary for personal data</p>
      <h1>Give AI agents and apps answers, not access.</h1>
      <p className="lede">
        Your app or agent asks Relay to run a registered operation on personal data. Relay checks the grant, fetches only what the operation needs, computes privately,
        and releases a result only if it fits a fixed public contract and a disclosure budget. The records stay behind the boundary.
      </p>
      <div className="row">
        <Link href="/demo" className="btn primary">Try the demos</Link>
        <Link href="/console" className="btn">Open the console</Link>
      </div>
      <p className="sm muted" style={{ marginTop: 12 }}>
        Open code: AGPL-3.0 core, Apache-2.0 browser SDK. This is a first version without an outside security review. <Link href="/trust">Read the limits.</Link>
      </p>

      <section className="rule" aria-labelledby="how">
        <p className="eyebrow">How it works</p>
        <h2 id="how">One boundary between the data and whoever asks</h2>
        <div className="flow">
          <div className="pane">
            <h3>Where the data lives</h3>
            <ul>
              <li>A person's calendar</li>
              <li>Their documents and notes</li>
              <li>Their bank export</li>
              <li>A company's database</li>
              <li>A company's internal API</li>
            </ul>
          </div>
          <Arrow />
          <div className="pane in">
            <h3>Relay</h3>
            <div className="steps">
              <div className="step"><b>1 Check</b>The grant must be valid and the request must fit the contract.</div>
              <div className="step"><b>2 Fetch</b>Read only what this operation needs.</div>
              <div className="step"><b>3 Compute</b>Rules, or an isolated AI model with no tools.</div>
              <div className="step"><b>4 Release</b>The result must match the contract, or nothing leaves.</div>
            </div>
            <div className="flow-bars">
              <div className="flow-bar"><b>Disclosure budget</b>Charged before any data is read.</div>
              <div className="flow-bar"><b>Audit log and receipts</b>Every release and every refusal is recorded.</div>
            </div>
          </div>
          <Arrow />
          <div className="pane out">
            <h3>Who gets results</h3>
            <ul>
              <li>Your app, over the REST API</li>
              <li>Your AI agent, over MCP</li>
              <li>Vendors and your customers' assistants</li>
            </ul>
            <pre style={{ margin: "10px 0 0" }}><code>{`{ "answer": true,\n  "reason": "ok" }`}</code></pre>
          </div>
        </div>
      </section>

      <section aria-labelledby="why">
        <p className="eyebrow">Why teams use it</p>
        <h2 id="why">For teams shipping an agent that touches personal data</h2>
        <div className="grid g3" style={{ marginTop: 12 }}>
          <div className="card top">
            <p className="lab">Contain the agent</p>
            <h3>The agent can ask. It cannot read.</h3>
            <p>An agent holds a token for one grant. It can call the operations in that grant and gets results in a fixed shape. A prompt that tricks the agent still reaches only those results.</p>
          </div>
          <div className="card top">
            <p className="lab">Pass the review</p>
            <h3>A short list to assess</h3>
            <p>Your app never holds raw data, tokens or credentials. A privacy or security reviewer looks at a few public contracts, each with a fixed output and a stated limit on what it can reveal.</p>
          </div>
          <div className="card top">
            <p className="lab">Prove it</p>
            <h3>A record of every operation</h3>
            <p>Each result comes with a receipt from a hash-chained log. In personal mode the person gets a private page that lists every operation and lets them revoke access.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="ops">
        <p className="eyebrow">Operations</p>
        <h2 id="ops">Five operations, each held to a public contract</h2>
        <div className="tw">
          <table>
            <thead><tr><th>Operation</th><th>Example</th><th>What is released</th><th>Mode</th></tr></thead>
            <tbody>
              {OPERATIONS.map((o) => (
                <tr key={o.op}>
                  <td><Link href={`/contracts#${o.op}`}><code>{o.op}</code></Link></td>
                  <td>{o.example}</td>
                  <td>{o.released}</td>
                  <td>{o.mode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="sm muted">The exact inputs, outputs and limits are in the <Link href="/contracts">contract catalogue</Link>.</p>
      </section>

      <section aria-labelledby="modes">
        <p className="eyebrow">Two modes, one engine</p>
        <h2 id="modes">A person approves, or a company sets the policy</h2>
        <div className="split" style={{ marginTop: 12 }}>
          <div className="pane">
            <h3>Personal mode</h3>
            <p><b>A person approves each app in a consent window.</b> They need no Relay account.</p>
            <ul style={{ paddingLeft: 18, margin: 0, fontSize: 14.5 }}>
              <li>The window shows what the app gets and what it never sees, in the words of the contract.</li>
              <li>The person connects a source: a calendar, documents or a bank export.</li>
              <li>They choose how long access lasts: 1, 7, 30 or 90 days.</li>
              <li>They get a private receipts page that shows every operation and lets them revoke.</li>
            </ul>
          </div>
          <div className="pane">
            <h3>Company mode</h3>
            <p><b>A company puts data it already holds behind the same boundary.</b> It sets the policy itself.</p>
            <ul style={{ paddingLeft: 18, margin: 0, fontSize: 14.5 }}>
              <li>The company connects a database (read-only queries) or an internal API.</li>
              <li>It registers the yes/no checks and totals that may be asked.</li>
              <li>It creates a policy grant and hands an agent a token bound to that grant.</li>
              <li>AI agents, vendors and customers' assistants get results. The records stay with the company.</li>
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="demos">
        <p className="eyebrow">Try it</p>
        <h2 id="demos">Five live demos</h2>
        <p className="lede">Each demo is a small app that talks to Relay over the same public API you would use. Sample data is built in, so you do not need to connect anything real.</p>
        <div className="grid g3">
          {DEMOS.map((d) => (
            <Link key={d.href} href={d.href} className="card">
              <p className="lab g">{d.op}</p>
              <h3>{d.name}</h3>
              <p>{d.text}</p>
            </Link>
          ))}
          <Link href="/demo" className="card green">
            <p className="lab">All demos</p>
            <h3>See the full list</h3>
            <p>Start here if you want to walk through all five.</p>
          </Link>
        </div>
      </section>

      <section className="rule" aria-labelledby="claims">
        <p className="eyebrow">Honest claims</p>
        <h2 id="claims">What we claim and what we do not</h2>
        <div className="grid g3" style={{ marginTop: 12 }}>
          <div className="card green">
            <p className="lab">Today</p>
            <ul>
              <li><b>Answers, not access.</b> Apps and agents receive results in a fixed shape.</li>
              <li><b>Bounded disclosure.</b> Each app can learn only this much, per person, per 30 days. The numbers are in the public contracts and apply to each approval.</li>
              <li><b>You never hold raw data, tokens or credentials.</b></li>
              <li><b>Open code</b>, a hash-chained log, receipts, and revoke.</li>
            </ul>
          </div>
          <div className="card sand">
            <p className="lab">Only after attested servers</p>
            <ul>
              <li>That nobody who operates Relay can read the data. Today Relay itself can technically read tokens and data.</li>
              <li>That the server runs exactly the published code. Today you can compare a source fingerprint, which does not prove what a server runs.</li>
              <li>Attested servers are planned. They are not built.</li>
            </ul>
          </div>
          <div className="card red">
            <p className="lab">Never</p>
            <ul>
              <li>That nothing is revealed. Every answer reveals a little, and the budget limits how much.</li>
              <li>That hidden instructions in data have no effect. They can still nudge a ranking inside the allowed outputs.</li>
              <li>That results cannot be combined. Two apps that pool their results can learn more than either alone.</li>
              <li>That data protection law stops applying to you, or that your responsibility moves to Relay.</li>
            </ul>
          </div>
        </div>
        <p className="sm muted" style={{ marginTop: 10 }}>The <Link href="/trust">trust page</Link> shows what is stored, how the limits work and what is still missing.</p>
      </section>

      <section aria-labelledby="pricing">
        <p className="eyebrow">Pricing</p>
        <h2 id="pricing">Free to self-host, paid when we run it for you</h2>
        <div className="grid g3 price" style={{ marginTop: 12 }}>
          <div className="card">
            <p className="lab">Open source</p>
            <p className="big">€0</p>
            <p>Self-host the full engine under AGPL-3.0.</p>
          </div>
          <div className="card">
            <p className="lab">Cloud Free</p>
            <p className="big">€0</p>
            <p>A sandbox for building and testing. Up to 25 connected users.</p>
          </div>
          <div className="card top">
            <p className="lab">Cloud Build</p>
            <p className="big">€79 <span className="per">per month</span></p>
            <p>250 active connected users included, then €0.40 each. AI operations €0.01 each.</p>
          </div>
          <div className="card top">
            <p className="lab">Cloud Scale</p>
            <p className="big">€499 <span className="per">per month</span></p>
            <p>2,500 active connected users included, then €0.20 each. Audit export, single sign-on and an uptime commitment.</p>
          </div>
          <div className="card">
            <p className="lab">Enterprise</p>
            <p className="big">from €15k <span className="per">per year</span></p>
            <p>A commercial licence. Relay runs in your own infrastructure.</p>
          </div>
          <div className="card sand">
            <p className="lab">Design-partner pilot</p>
            <p className="big">€6k to €12k <span className="per">fixed</span></p>
            <p>A fixed price for an 8-week pilot.</p>
          </div>
        </div>
        <p className="note">Billing is not built into this version. Plans are set by agreement.</p>
      </section>

      <section aria-labelledby="start">
        <h2 id="start">Start with one operation</h2>
        <p className="lede">Create an app in the console, open the consent window from your page, and run your first operation from your server.</p>
        <div className="row">
          <Link href="/docs" className="btn primary">Read the docs</Link>
          <Link href="/contracts" className="btn">Browse the contracts</Link>
        </div>
      </section>
    </Site>
  );
}
