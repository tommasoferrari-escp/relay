import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/app/components/Site";
import { Icon } from "@/app/components/Icon";
import { CONTRACTS, type Contract, contractHash } from "@/lib/contracts";
import "../public-pages.css";

export const metadata: Metadata = {
  title: "Contracts",
  description: "The public catalogue of Relay operations: what each one takes, what it releases, and how much it can reveal.",
};

const COMPUTE: Record<string, { label: string; text: string }> = {
  rules: { label: "Rules", text: "Fixed rules compute the result. No AI model is involved." },
  ai: {
    label: "AI model, then a check",
    text: "An isolated AI model with no tools reads the person's documents and returns an ordering. Relay accepts it only if it is a valid selection of the registered options. If no model is configured, or its reply is not valid, word-matching rules do the ranking.",
  },
  ai_then_person_review: {
    label: "Suggestion, then the person decides",
    text: "On the consent screen an AI model (or rules, when no model is configured) suggests a value for each question. The person sees every suggestion and ticks what to share. Later calls release exactly the ticked facts. Nothing is computed again.",
  },
};

const SOURCE: Record<string, string> = {
  calendar: "The person's calendar, read as busy and free times only.",
  documents: "Documents and notes the person shared.",
  transactions: "In personal mode, the person's bank export, reduced to date, amount and category. In company mode, one number from a query the company registered.",
  company: "A record the company holds, read through its database or API connector.",
};

/** How the cost of one answer is counted, per operation. Mirrors the bits() function of each operation in lib/ops. */
const COST: Record<string, string> = {
  find_slots: "The cost is the number of bits needed to name any choice of up to 3 slots on the grid. A 7-day window with 60-minute slots has 161 possible start times and costs 19.41 bits. A 14-day window with 30-minute slots costs 22.6 bits.",
  rank_options: "The cost is the number of bits needed to name an ordered pick of top_k options out of the registered set. The top 3 of 8 options cost 8.4 bits. The top 3 of 20 cost 12.74 bits.",
  check: "The cost depends on how many different answers the check can give: ok, not_found, and one code per registered failure. A check with three failure codes has five possible answers and costs 2.33 bits.",
  aggregate: "The cost depends on how many ranges the total has. Four boundaries make five ranges, which cost 2.33 bits. In company mode the extra answer \"too few to show\" counts as one more possibility.",
  profile: "The cost adds up every question on the form, counting each option plus \"not shared\". The cost is charged for the whole form, whatever the person ticked.",
};

const MODE_LABEL: Record<string, string> = { personal: "Personal mode", company: "Company mode" };

function possibilities(bits: number): string {
  const n = Math.pow(2, bits);
  if (n < 1000) return `one choice among ${Math.round(n)}`;
  if (n < 1e6) return `one choice among about ${Math.round(n / 1000).toLocaleString("en-GB")} thousand`;
  if (n < 1e9) return `one choice among about ${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} million`;
  return `one choice among about ${(n / 1e9).toFixed(1)} billion`;
}

const hours = (h: number) => (h === 1 ? "1 hour" : `${h} hours`);
const pretty = (k: string) => k.replace(/_/g, " ");

function ContractBlock({ c }: { c: Contract }) {
  const compute = COMPUTE[c.compute] ?? { label: c.compute, text: "" };
  const d = c.disclosure;
  return (
    <article className="flow" id={c.operation} aria-labelledby={`${c.operation}-title`}>
      <h2 id={`${c.operation}-title`}>{c.title}</h2>
      <div className="chips">
        <code>{c.operation}</code>
        {c.modes.map((m) => <span key={m} className="chip">{MODE_LABEL[m] ?? m}</span>)}
        <span className="chip">{compute.label}</span>
      </div>
      <p className="lede">{c.summary}</p>

      <div className="panels c2">
        <div className="stack s">
          <h3>The app gets</h3>
          <ul className="marks">
            <li><Icon name="check" className="s ok" /><span>{c.consent.gets}</span></li>
          </ul>
        </div>
        <div className="stack s deep">
          <h3>The app never sees</h3>
          <ul className="marks">
            <li><Icon name="x" className="s bad" /><span>{c.consent.never_sees}</span></li>
          </ul>
        </div>
      </div>
      <p className="small muted">These two lines are the exact wording a person reads in the consent window.</p>

      <div className="panels c2">
        <div className="stack s">
          <h3>How it is computed</h3>
          <p>{compute.text}</p>
          <p><b>Reads:</b> {SOURCE[c.source] ?? c.source}</p>
        </div>
        <div className="stack s deep">
          <h3>Never released</h3>
          <ul className="marks">
            {c.never_released.map((n) => <li key={n}><Icon name="x" className="s bad" /><span>{n}</span></li>)}
          </ul>
        </div>
      </div>

      <h3>How much it can reveal</h3>
      <div className="panels c2 figures">
        <div className="stack s">
          <p className="label">One answer</p>
          <p className="reading">{d.max_bits_per_call}<small>bits</small></p>
          <p className="small muted">At most. That is {possibilities(d.max_bits_per_call)}.</p>
        </div>
        <div className="stack s">
          <p className="label">New answers per 30 days</p>
          <p className="reading">{d.calls_per_30_days.toLocaleString("en-GB")}</p>
          <p className="small muted">Per person and app (per policy grant in company mode). Repeats of a stored answer are not counted.</p>
        </div>
        <div className="stack s">
          <p className="label">Total per 30 days</p>
          <p className="reading">{d.bits_per_30_days.toLocaleString("en-GB")}<small>bits</small></p>
          <p className="small muted">Per person and app, across all new answers. When it is used up, new questions are refused until the period ends.</p>
        </div>
        <div className="stack s">
          <p className="label">Same question, same answer</p>
          <p className="reading">{hours(d.cache_hours)}</p>
          <p className="small muted">Asking the same question again inside the same {d.cache_hours}-hour window returns the stored answer at no cost. Windows follow the UTC clock.</p>
        </div>
      </div>
      {COST[c.operation] && <p className="small muted">{COST[c.operation]}</p>}

      {Object.keys(c.fixed ?? {}).length > 0 && (
        <>
          <h3>Fixed by the contract</h3>
          <dl className="kv">
            {Object.entries(c.fixed).map(([k, v]) => (
              <Fragment key={k}>
                <dt>{pretty(k)}</dt>
                <dd><code>{String(v)}</code></dd>
              </Fragment>
            ))}
          </dl>
        </>
      )}

      <h3>Schemas and version</h3>
      <details className="fold">
        <summary>Input schema: what a request may contain</summary>
        <pre><code>{JSON.stringify(c.input, null, 2)}</code></pre>
      </details>
      <details className="fold">
        <summary>Output schema: the only shape a result may have</summary>
        <pre><code>{JSON.stringify(c.output, null, 2)}</code></pre>
      </details>
      <dl className="kv">
        <dt>Version</dt><dd><code>{c.version}</code></dd>
        <dt>Contract hash</dt><dd><span className="measured instrument">{contractHash(c.operation)}</span></dd>
      </dl>
    </article>
  );
}

export default function ContractsPage() {
  const all = Object.values(CONTRACTS);
  return (
    <Site active="/contracts">
      <header className="page-head">
        <h1>Contracts</h1>
        <p className="lede">
          A contract is the fixed, public description of one operation: what a request may contain, the only shape a result may have, and how much a result can reveal.
          Relay refuses any request that does not fit the contract and blocks any result that does not match it.
        </p>
      </header>

      <div className="read-layout">
        <nav className="toc" aria-label="On this page">
          <p className="label">On this page</p>
          <ol>
            <li><a href="#overview">How to read a contract</a></li>
            {all.map((c) => <li key={c.operation}><a href={`#${c.operation}`}>{c.title}</a></li>)}
          </ol>
        </nav>

        <div className="read">
          <section className="flow" id="overview" aria-labelledby="overview-title">
            <h2 id="overview-title">How to read a contract</h2>
            <div className="panels c2">
              <div className="stack s">
                <h3>What a contract fixes</h3>
                <ul>
                  <li>The input: a few fields with a short list of allowed values.</li>
                  <li>The output: one exact shape, checked before anything is released.</li>
                  <li>The limits: how much one answer can carry, and how much a grant can collect in 30 days.</li>
                  <li>The wording a person reads in the consent window.</li>
                </ul>
              </div>
              <div className="stack s">
                <h3>What "bits" means</h3>
                <p>
                  Bits measure how much an answer can tell the app. One bit is one yes/no question's worth of information. A result that can carry 10 bits is one choice among about
                  a thousand possible results. Fewer bits means the app can learn less from one answer.
                </p>
                <p>Relay counts the upper bound for each request and charges it to the grant's budget before any data is read.</p>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Operation</th><th>Mode</th><th>Max per answer</th><th>New answers / 30 days</th><th>Total / 30 days</th><th>Same answer for</th></tr>
                </thead>
                <tbody>
                  {all.map((c) => (
                    <tr key={c.operation}>
                      <td><a href={`#${c.operation}`}><code>{c.operation}</code></a><br /><span className="small muted">{c.title}</span></td>
                      <td>{c.modes.join(", ")}</td>
                      <td>{c.disclosure.max_bits_per_call} bits</td>
                      <td>{c.disclosure.calls_per_30_days.toLocaleString("en-GB")}</td>
                      <td>{c.disclosure.bits_per_30_days.toLocaleString("en-GB")} bits</td>
                      <td>{hours(c.disclosure.cache_hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="notice">
              <Icon name="info" />
              <p>
                <b>How to read the limits.</b> The budget is counted per person, per app and per operation, so approving the same app again does not reset it. In company mode it is counted per policy grant. The 30-day
                period starts when the grant is created. If a person approves the same app again, the new grant has its own budget. Two apps that pool their results can learn more than
                either alone.
              </p>
            </div>

            <p className="small muted">
              Machine-readable version: <a href="/api/v1/contracts"><code>GET /api/v1/contracts</code></a>. It needs no key and includes each contract's hash. The same hash is returned
              with every result and stored in every receipt, so anyone can tell which rules produced a result. <Link href="/docs#operations">How to call an operation.</Link>
            </p>
          </section>

          {all.map((c) => <ContractBlock key={c.operation} c={c} />)}
        </div>
      </div>
    </Site>
  );
}
