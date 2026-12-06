import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { Site } from "@/app/components/Site";
import { Icon } from "@/app/components/Icon";
import "../public-pages.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Trust",
  description: "What Relay protects between a company's tools and its AI agents, what is stored, how disclosure is bounded, and what is not built yet.",
};

type RedteamTest = { id: string; group: string; title: string; status: string };
type Redteam = { generated_at: string; passed: number; total: number; tests: RedteamTest[] };
type Fingerprint = { fingerprint: string; files: number; generated_at: string };

async function readPublicJson(name: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "public", name), "utf8"));
  } catch {
    return null;
  }
}

function asRedteam(v: any): Redteam | null {
  if (!v || typeof v !== "object" || !Array.isArray(v.tests) || typeof v.passed !== "number" || typeof v.total !== "number") return null;
  const tests: RedteamTest[] = v.tests
    .filter((t: any) => t && typeof t === "object")
    .map((t: any) => ({ id: String(t.id ?? ""), group: String(t.group ?? ""), title: String(t.title ?? ""), status: String(t.status ?? "") }));
  return { generated_at: String(v.generated_at ?? ""), passed: v.passed, total: v.total, tests };
}

function asFingerprint(v: any): Fingerprint | null {
  if (!v || typeof v !== "object" || typeof v.fingerprint !== "string" || !v.fingerprint) return null;
  const files = typeof v.files === "number" ? v.files : Array.isArray(v.files) ? v.files.length : 0;
  return { fingerprint: v.fingerprint, files, generated_at: String(v.generated_at ?? "") };
}

const when = (iso: string) => {
  const t = Date.parse(iso);
  return isNaN(t) ? iso : `${new Date(t).toISOString().slice(0, 16).replace("T", " ")} UTC`;
};

function StatusChip({ status }: { status: string }) {
  const s = status.toLowerCase();
  if (["pass", "passed", "ok"].includes(s)) return <span className="chip ok">pass</span>;
  if (["fail", "failed", "error"].includes(s)) return <span className="chip bad">fail</span>;
  return <span className="chip">{status || "unknown"}</span>;
}

const PIPELINE: { name: string; short: string; text: string }[] = [
  { name: "Check", short: "The grant, the request and its definitions must all be valid.", text: "The grant must belong to the calling app, must not be revoked or expired, and must cover this operation. The request must match the contract's input schema, and any definition it names must be one the grant covers, unchanged." },
  { name: "Budget", short: "The most the answer could reveal must fit the limits.", text: "Relay works out the most this answer could reveal, in bits. If that is above the contract's limit, or the grant's 30-day budget cannot cover it, the request stops here, before any data is read." },
  { name: "Fetch", short: "Only what the question needs is read.", text: "Only what the operation needs is read: busy times for a slot search, the fields of one record for a check, one number for a total." },
  { name: "Compute", short: "Fixed rules, or one AI call without tools or memory.", text: "Fixed rules, or one call to an AI model that has no tools and no memory. Whatever the model returns is treated as untrusted." },
  { name: "Release", short: "The result must match the contract, or nothing leaves.", text: "The result must match the contract's output schema and the operation's own checks, such as \"every ID is a registered option\". If it does not, nothing is released and the block is logged." },
  { name: "Record", short: "The release joins a sealed log. The caller gets a receipt.", text: "The release is appended to a hash-chained log. The caller gets the result with a receipt ID." },
];

const BOUNDS: { name: string; short: string; text: string }[] = [
  { name: "A fixed shape", short: "Each answer has one schema, with no free text field.", text: "Each operation has one output schema. A result is up to three time slots, a few option IDs, a yes/no with a reason code, a range, or ticked facts. There is no free text field for data to leave through." },
  { name: "Shaped questions", short: "Inputs are short lists of allowed values, never a query.", text: "Inputs are short lists of allowed values: a window of 3, 7 or 14 days, a registered ID, a parameter that must match a registered pattern. An app cannot write its own query." },
  { name: "Same question, same answer", short: "Asking again inside the time window reveals nothing new.", text: "Similar requests are brought to one canonical form. Inside one time window the same question returns the stored answer, so asking again reveals nothing new." },
  { name: "A budget", short: "Every answer is charged in bits to a 30-day budget.", text: "Each answer is charged in bits to a 30-day budget, per person, per app and per operation (per agent in company mode, also after it is removed and added again). When the budget or the call count is used up, new questions are refused until the period ends. The budget follows the person for one app, so approving the same app again does not reset it. In company mode it belongs to the policy grant, so it limits the agent as a whole, across all records." },
  { name: "Pinned definitions", short: "Change a definition and old grants stop until a new approval.", text: "Option lists, totals, profile forms and checks are hashed when the grant is created. If the app changes a definition afterwards, requests under the old grant are refused until there is a new approval." },
];

const STORED: { what: string; short: string; how: string }[] = [
  { what: "Calendar file (.ics)", short: "Event timing only, encrypted. Titles, attendees and locations are never stored.", how: "Reduced while parsing to start, duration, time zone, repeat rule and skipped dates. Titles, attendees, locations and descriptions are dropped and never stored. The reduced list is stored encrypted." },
  { what: "Live calendar address", short: "The address only, encrypted. The feed is not kept.", how: "Only the address is stored, encrypted. The feed is fetched when an operation runs, reduced to timing in memory, and not kept." },
  { what: "Google Calendar sign-in", short: "A refresh token limited to free/busy, encrypted.", how: "A refresh token limited to Google's free/busy permission, stored encrypted. Relay asks Google for busy times only." },
  { what: "Outlook calendar sign-in", short: "A refresh token limited to times and free/busy, encrypted.", how: "A refresh token limited to Microsoft's basic calendar permission, stored encrypted and renewed when used. Relay asks for start, end and free/busy state only." },
  { what: "GitHub sign-in", short: "A few lines of counts, encrypted. No token.", how: "Relay asks GitHub once for account age, repository and contribution counts and languages, writes a short summary and gives the access back. The summary is stored encrypted. The token and repository names are not stored." },
  { what: "Bank sign-in", short: "A session id from the bank service, encrypted. No rows.", how: "The person signs in at their own bank through Enable Banking, a licensed account information service. Relay stores a session id, encrypted. Transactions are read when a question is asked, reduced to date, signed amount and category in memory, and not kept. Enable Banking sees the account data too." },
  { what: "Stripe key", short: "The person's restricted, read-only key, encrypted.", how: "A restricted key the person creates in Stripe, stored encrypted. Secret keys are refused. Relay reads balance transactions when a question is asked and adds them up per day in memory; single payments are not kept." },
  { what: "Documents and notes", short: "The full text, encrypted.", how: "The text is stored encrypted, up to 400,000 characters per file. Ranking and profile suggestions need the text itself, so it is not reduced further. At most 24,000 characters are used in one computation." },
  { what: "Bank export (CSV)", short: "Date, amount and category per row, encrypted.", how: "Each row is reduced to date, signed amount and a category. The description and merchant text are dropped after categorising. Up to 20,000 rows are stored, encrypted." },
  { what: "Company connectors", short: "Connection details, encrypted. Records are not copied into Relay.", how: "The database connection string, the API or MCP server address and one header, or a read key for Stripe, HubSpot or a tool from the list, stored encrypted. Records are read when an operation runs and are not copied into Relay." },
  { what: "The browser a person used", short: "A random cookie ID that ties sources to one browser.", how: "A random id in a cookie on Relay's own address. Sources are tied to it, and an approval can only use sources connected from the same browser. An app that holds a consent link but not the person's browser sees none of their sources and cannot approve on their behalf. On a new browser the person connects their sources again." },
  { what: "Keys and tokens", short: "SHA-256 hashes. Console passwords as scrypt hashes.", how: "API keys, link tokens, agent tokens and receipt links are stored as SHA-256 hashes. Console passwords are stored as scrypt hashes." },
  { what: "Audit log", short: "Every event, with requests and released results. Not encrypted by Relay.", how: "Every approval, source change, release, refusal and block. A release entry holds the request, the released result and its hash, the bits charged, and how it was computed. Log entries are not encrypted by Relay." },
  { what: "Stored answers", short: "Each released result, so repeats match.", how: "The released result of each question, so the same question returns the same answer." },
  { what: "The person's ID", short: "Exactly as your app sends it. Send an opaque ID.", how: "The ID your app uses for the person, exactly as you send it. Send an opaque ID, not an email address." },
];

const NOT_BUILT: { item: string; today: string }[] = [
  { item: "Attested servers", today: "Planned. Until then Relay itself can technically read tokens and data." },
  { item: "Reproducible container builds", today: "You cannot yet rebuild the deployed image and compare it bit for bit." },
  { item: "Outside security review", today: "Not done. This deployment is a first version." },
  { item: "Review of field lookups", today: "Not done. Off for every company unless it switches them on." },
  { item: "Use by customers", today: "None yet. AI tools on company data, the use we lead with, is untested with companies." },
  { item: "Connectors on real accounts", today: "Not run yet. Every connector is tested against stand-ins only." },
  { item: "Billing", today: "Not built. The prices on the home page are planned, and nobody is charged." },
  { item: "Access per employee", today: "An idea for later. Today access is set per AI tool, not per person." },
  { item: "Actions by AI tools", today: "Planned. Today an AI tool can only ask; it cannot change anything." },
  { item: "Email receipts", today: "People reach their receipts through the private link shown after approval." },
  { item: "OAuth sign-in for MCP", today: "Agents use a bearer token bound to one grant." },
  { item: "Published log heads", today: "The log's latest hash is not yet published outside Relay's database." },
];

const NEVER: { item: string; text: string }[] = [
  { item: "Zero disclosure", text: "Every answer reveals a little. The budget limits how much." },
  { item: "Immunity to hidden instructions", text: "Text in a person's data can still nudge a ranking inside the allowed outputs." },
  { item: "Protection across apps and agents", text: "The budget does not span them. Two agents that pool results learn more." },
  { item: "Control after release", text: "What an app does with a result afterwards is outside Relay." },
  { item: "A legal shield", text: "Data protection law still applies, and your responsibility does not move to Relay." },
  { item: "A log nobody can roll back", text: "Someone with database access and an old copy could restore it unnoticed." },
  { item: "Proof of what the server runs", text: "The source fingerprint covers the published code, not the running server." },
];

const TOC: [string, string][] = [
  ["today", "What Relay does today"],
  ["not-built", "Not built yet"],
  ["limits", "What it never claims"],
  ["stored", "What is stored"],
  ["report", "Report a problem"],
];

export default async function TrustPage() {
  const [redteam, fingerprint] = await Promise.all([readPublicJson("redteam.json").then(asRedteam), readPublicJson("fingerprint.json").then(asFingerprint)]);
  const allPassed = redteam ? redteam.total > 0 && redteam.passed === redteam.total : false;

  return (
    <Site active="/trust">
      <header className="page-head">
        <h1>What Relay protects, and what not</h1>
        <p className="lede">One small, fixed pipeline sits between a company&apos;s tools and every agent that asks.</p>
        <div className="notice">
          <Icon name="alert" />
          <p>
            <b>Where it stands.</b> The code is open and the limits are enforced in code. This is a first version: no outside security review, no customer has used it yet, and
            Relay itself can technically read tokens and data.
          </p>
        </div>
      </header>

      <div className="read-layout">
        <nav className="toc" aria-label="On this page">
          <p className="label">On this page</p>
          <ol>
            {TOC.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}
          </ol>
        </nav>

        <div className="read">
          <section className="flow" aria-labelledby="today">
            <h2 id="today">What Relay does today</h2>

            <h3 id="pipeline">Six steps, always in this order</h3>
            <dl className="terms">
              {PIPELINE.map((s, i) => (<div key={s.name}><dt>{i + 1}. {s.name}</dt><dd>{s.short}</dd></div>))}
            </dl>
            <details className="fold">
              <summary>The six steps in full</summary>
              <dl className="terms">
                {PIPELINE.map((s, i) => (<div key={s.name}><dt>{i + 1}. {s.name}</dt><dd>{s.text}</dd></div>))}
              </dl>
              <p>Requests from the REST API and from agents over MCP use the same code path.</p>
              <p>
                Between steps 1 and 2 Relay looks for a stored answer to the same question. If there is one, it is returned and nothing else runs. The budget is charged before the
                data is read, so a request that fails during fetch or compute still counts.
              </p>
            </details>

            <h3 id="bounded">Five limits on what apps learn</h3>
            <dl className="terms">
              {BOUNDS.map((b) => (<div key={b.name}><dt>{b.name}</dt><dd>{b.short}</dd></div>))}
            </dl>
            <details className="fold">
              <summary>The five limits in full</summary>
              <dl className="terms">
                {BOUNDS.map((b) => (<div key={b.name}><dt>{b.name}</dt><dd>{b.text}</dd></div>))}
              </dl>
            </details>
            <p className="small muted">The numbers are in the <Link href="/contracts">contracts</Link>: bits per answer, 30-day budget and time window.</p>

            <h3 id="log">A sealed log and receipts</h3>
            <dl className="terms">
              <div><dt>Sealed log</dt><dd>One chain per person. An edit, removal or reorder breaks it.</dd></div>
              <div><dt>Receipts</dt><dd>Every result carries a receipt ID the app's server can fetch.</dd></div>
              <div><dt>Receipts page</dt><dd>The person sees every answer, and can end access and remove sources.</dd></div>
            </dl>
            <details className="fold">
              <summary>Log and receipts in full</summary>
              <p>
                Each person has their own chain of entries. Company-mode apps have one chain per app. Every entry is sealed together with the entry before it, using a key that is
                not in the database. The newest position is kept in a separately sealed record. An edited, removed, reordered or re-sealed entry breaks the chain, and so does
                cutting entries off the end.
              </p>
              <p>Recorded: approvals, declined requests, source changes, releases, refused requests on a grant, blocked results, revocations and issued agent tokens. In company mode each entry names the agent that asked.</p>
              <p className="small muted">Field lookups are off by default. If a company switches them on, an agent can receive up to five listed fields of one record, and the log holds those values.</p>
              <p>A receipt holds the operation, contract version and hash, hash of the output, bits charged, and its position in the chain.</p>
              <p>
                In personal mode the person gets a private receipts page. It lists every operation with what was released, re-checks the chain each time it loads, and has buttons
                to revoke access and remove sources. The page is private to whoever has its link.
              </p>
              <p>
                Limit: the log is stored in Relay's own database. Someone who can write to the database and saved an earlier copy could put the whole log and its head back to
                that earlier state, and this would not show until the latest seal is published somewhere outside Relay. Someone who also holds the key can re-seal anything.
              </p>
            </details>

            <h3 id="redteam">Attack tests</h3>
            {redteam ? (
              <>
                <div className={`notice ${allPassed ? "ok" : "bad"}`}>
                  <Icon name={allPassed ? "check" : "x"} />
                  <p>
                    <b>{redteam.passed} of {redteam.total} attack tests passed.</b>{redteam.generated_at ? <> Results generated {when(redteam.generated_at)}.</> : null}
                  </p>
                </div>
                <details className="fold">
                  <summary>All {redteam.tests.length} tests</summary>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Test</th><th>Group</th><th>What it tries</th><th>Result</th></tr></thead>
                      <tbody>
                        {redteam.tests.map((t, i) => (
                          <tr key={`${t.id}-${i}`}>
                            <td><code>{t.id}</code></td>
                            <td>{t.group}</td>
                            <td>{t.title}</td>
                            <td><StatusChip status={t.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            ) : (
              <div className="notice"><Icon name="info" /><p>Attack-test results are not published for this deployment yet.</p></div>
            )}
            <p className="small muted">
              Each test tries to get something past the boundary. Run them with <code>npm run redteam</code>; a version is meant to ship only when all pass. Passing shows that these
              attacks failed, not that no attack can succeed.
            </p>

            <h3 id="fingerprint">Which code was published</h3>
            {fingerprint ? (
              <dl className="kv">
                <dt>Fingerprint</dt><dd><span className="measured instrument">{fingerprint.fingerprint}</span></dd>
                {fingerprint.files > 0 && (<><dt>Files hashed</dt><dd>{fingerprint.files.toLocaleString("en-GB")}</dd></>)}
                {fingerprint.generated_at && (<><dt>Generated</dt><dd>{when(fingerprint.generated_at)}</dd></>)}
              </dl>
            ) : (
              <div className="notice"><Icon name="info" /><p>No source fingerprint is published for this deployment yet.</p></div>
            )}
            <p className="small muted">A hash of the source tree. Recompute it from the repository with <code>node scripts/fingerprint.mjs</code> and compare.</p>
          </section>

          <section className="flow" aria-labelledby="not-built">
            <h2 id="not-built">What is not built yet</h2>
            <dl className="terms">
              {NOT_BUILT.map((r) => (<div key={r.item}><dt>{r.item}</dt><dd>{r.today}</dd></div>))}
            </dl>
          </section>

          <section className="flow" aria-labelledby="limits">
            <h2 id="limits">What Relay never claims</h2>
            <dl className="terms">
              {NEVER.map((r) => (<div key={r.item}><dt>{r.item}</dt><dd>{r.text}</dd></div>))}
            </dl>
          </section>

          <section className="flow" aria-labelledby="stored">
            <h2 id="stored">What is stored</h2>
            <dl className="terms">
              {STORED.map((r) => (<div key={r.what}><dt>{r.what}</dt><dd>{r.short}</dd></div>))}
              <div><dt>Encryption</dt><dd>AES-256-GCM, one data key per source. Whoever operates Relay can decrypt.</dd></div>
              <div><dt>AI model calls</dt><dd>Document text goes to the model provider. Without a model key, nothing does.</dd></div>
              <div><dt>Never</dt><dd>User data is never sold and never used for training by Relay.</dd></div>
            </dl>
            <details className="fold">
              <summary>Storage in full</summary>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>What</th><th>How it is kept</th></tr></thead>
                  <tbody>
                    {STORED.map((r) => (<tr key={r.what}><td>{r.what}</td><td>{r.how}</td></tr>))}
                  </tbody>
                </table>
              </div>
            </details>
            <details className="fold">
              <summary>Encryption and AI calls</summary>
              <p>Each source is encrypted with AES-256-GCM under its own data key. The data key is wrapped by a master key from the server's environment, and each record is bound to its owner.</p>
              <p>The master key sits on the server. Whoever operates Relay can decrypt what is stored. This is the limit that attested servers are meant to remove.</p>
              <p>Ranking and profile suggestions call the configured model provider. The person's document text and the registered options are sent in that call. The model gets no tools.</p>
              <p>Without a model key these operations run on rules, and nothing is sent to a model provider.</p>
            </details>
          </section>

          <section className="flow" aria-labelledby="report">
            <h2 id="report">How to report a problem</h2>
            <dl className="terms">
              <div><dt>Where</dt><dd>Privately, to the address in <code>SECURITY.md</code> of the repository. No public issue.</dd></div>
              <div><dt>What to send</dt><dd>What you found, how to reproduce it, what an attacker could gain.</dd></div>
              <div><dt>In scope</dt><dd>Getting data past the boundary, bypassing a grant or budget, breaking the log.</dd></div>
              <div><dt>Please</dt><dd>Do not test against other people's data.</dd></div>
            </dl>
            <p className="small muted"><Link href="/docs">Developer documentation</Link></p>
          </section>
        </div>
      </div>
    </Site>
  );
}
