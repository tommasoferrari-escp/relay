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
    text: "In the approval window an AI model (or rules, when no model is configured) suggests a value for each question. The person sees every suggestion and ticks what to share. Later calls release exactly the ticked facts. Nothing is computed again.",
  },
};

const SOURCE: Record<string, string> = {
  calendar: "The person's calendar, as busy and free times only.",
  documents: "Documents and notes the person shared.",
  transactions: "Personal mode: the person's bank export, reduced to date, amount and category. Company mode: one number from a registered query.",
  company: "One record the company holds, through its database or API connector.",
};

/** How the cost of one answer is counted, per operation. Mirrors the bits() function of each operation in lib/ops. */
const COST: Record<string, string> = {
  find_slots: "The cost is the number of bits needed to name any choice of up to 3 slots on the grid. A 7-day window with 60-minute slots has 161 possible start times and costs 19.41 bits. A 14-day window with 30-minute slots costs 22.6 bits.",
  rank_options: "The cost is the number of bits needed to name an ordered pick of top_k options out of the registered set. The top 3 of 8 options cost 8.4 bits. The top 3 of 20 cost 12.74 bits.",
  check: "The cost depends on how many different answers the check can give: ok, not_found, and one code per registered failure. A check with three failure codes has five possible answers and costs 2.33 bits.",
  aggregate: "The cost depends on how many ranges the total has. Four boundaries make five ranges, which cost 2.33 bits. In company mode the extra answer \"too few to show\" counts as one more possibility.",
  lookup: "The cost is charged at the widest the registered fields can be, whatever the record holds: one bit for found or not, plus each field's possible values and \"nothing\". A status with four words and a day cost 18.86 bits. A definition wider than the limit for one answer cannot be saved. Off for every company until that company switches it on.",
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
const fields = (schema: object) => Object.keys((schema as { properties?: Record<string, unknown> }).properties ?? {});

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

      <div className="table-wrap">
        <table className="facts">
          <tbody>
            <tr><th scope="row">The app gets</th><td><span className="row"><Icon name="check" className="s ok" /><span>{c.consent.gets}</span></span></td></tr>
            <tr><th scope="row">The app never sees</th><td><span className="row"><Icon name="x" className="s bad" /><span>{c.consent.never_sees}</span></span></td></tr>
            <tr><th scope="row">Input</th><td>{fields(c.input).map((f, i) => <Fragment key={f}>{i > 0 ? ", " : ""}<code>{f}</code></Fragment>)}</td></tr>
            <tr><th scope="row">Output</th><td>{fields(c.output).map((f, i) => <Fragment key={f}>{i > 0 ? ", " : ""}<code>{f}</code></Fragment>)}</td></tr>
            <tr><th scope="row">Reads</th><td>{SOURCE[c.source] ?? c.source}</td></tr>
            <tr><th scope="row">One answer</th><td>At most <span className="measured instrument">{d.max_bits_per_call} bits</span>, {possibilities(d.max_bits_per_call)}</td></tr>
            <tr><th scope="row">New answers per 30 days</th><td><span className="measured instrument">{d.calls_per_30_days.toLocaleString("en-GB")}</span></td></tr>
            <tr><th scope="row">Total per 30 days</th><td><span className="measured instrument">{d.bits_per_30_days.toLocaleString("en-GB")} bits</span></td></tr>
            <tr><th scope="row">Same question, same answer</th><td><span className="measured instrument">{hours(d.cache_hours)}</span></td></tr>
            {Object.entries(c.fixed ?? {}).map(([k, v]) => (
              <tr key={k}><th scope="row">Fixed: {pretty(k)}</th><td><code>{String(v)}</code></td></tr>
            ))}
            <tr><th scope="row">Version</th><td><code>{c.version}</code></td></tr>
            <tr><th scope="row">Contract hash</th><td><span className="measured instrument">{contractHash(c.operation)}</span></td></tr>
          </tbody>
        </table>
      </div>

      <p className="label">Never released</p>
      <ul className="chips never">
        {c.never_released.map((n) => <li key={n} className="chip bad">{n}</li>)}
      </ul>

      <details className="fold">
        <summary>How it is computed</summary>
        <p>{compute.text}</p>
        {COST[c.operation] && <p>{COST[c.operation]}</p>}
      </details>
      <details className="fold">
        <summary>Input schema</summary>
        <pre><code>{JSON.stringify(c.input, null, 2)}</code></pre>
      </details>
      <details className="fold">
        <summary>Output schema</summary>
        <pre><code>{JSON.stringify(c.output, null, 2)}</code></pre>
      </details>
    </article>
  );
}

export default function ContractsPage() {
  const all = Object.values(CONTRACTS);
  return (
    <Site active="/contracts">
      <header className="page-head">
        <h1>Contracts</h1>
        <p className="lede">The public rules of each question: what goes in, what comes out, how much it reveals.</p>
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
            <p>Relay refuses any request that does not fit the contract and blocks any result that does not match it.</p>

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

            <dl className="terms">
              <div><dt>Bits</dt><dd>How much an answer can tell the app. 10 bits is one choice among about a thousand.</dd></div>
              <div><dt>Budget</dt><dd>What a grant can collect in 30 days. Charged before any data is read.</dd></div>
              <div><dt>Gets, never sees</dt><dd>The exact wording a person reads in the approval window.</dd></div>
              <div><dt>Hash</dt><dd>Returned with every result and stored in every receipt.</dd></div>
            </dl>

            <details className="fold">
              <summary>How limits are counted</summary>
              <ul>
                <li>One bit is one yes/no question's worth of information. Fewer bits means the app learns less from one answer.</li>
                <li>Relay charges the upper bound for each request, whatever the answer turns out to be.</li>
                <li>Personal mode: counted per person, per app and per operation. Approving the same app again does not reset it. The 30-day period starts when the person first appears for the app.</li>
                <li>Company mode: counted per policy grant, from the day it is created.</li>
                <li>When the budget or the call count is used up, new questions are refused until the period ends.</li>
                <li>The same question inside the same time window returns the stored answer at no cost. Windows follow the UTC clock.</li>
                <li>Two apps that pool their results can learn more than either alone.</li>
              </ul>
            </details>

            <p className="small muted">
              Machine-readable, no key needed: <a href="/api/v1/contracts"><code>GET /api/v1/contracts</code></a>. <Link href="/docs#operations">How to call an operation.</Link>
            </p>
          </section>

          {all.map((c) => <ContractBlock key={c.operation} c={c} />)}
        </div>
      </div>
    </Site>
  );
}
