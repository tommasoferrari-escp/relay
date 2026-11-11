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
  description: "How trust in Relay is meant to work, what is stored, how disclosure is bounded, and what is not built yet.",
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

const PIPELINE: { name: string; text: string }[] = [
  { name: "Check", text: "The grant must belong to the calling app, must not be revoked or expired, and must cover this operation. The request must match the contract's input schema, and any definition it names must be one the grant covers, unchanged." },
  { name: "Budget", text: "Relay works out the most this answer could reveal, in bits. If that is above the contract's limit, or the grant's 30-day budget cannot cover it, the request stops here, before any data is read." },
  { name: "Fetch", text: "Only what the operation needs is read: busy times for a slot search, the fields of one record for a check, one number for a total." },
  { name: "Compute", text: "Fixed rules, or one call to an AI model that has no tools and no memory. Whatever the model returns is treated as untrusted." },
  { name: "Release", text: "The result must match the contract's output schema and the operation's own checks, such as \"every ID is a registered option\". If it does not, nothing is released and the block is logged." },
  { name: "Record", text: "The release is appended to a hash-chained log. The caller gets the result with a receipt ID." },
];

const STORED: { what: string; how: string }[] = [
  { what: "Calendar file (.ics)", how: "Reduced while parsing to start, duration, time zone, repeat rule and skipped dates. Titles, attendees, locations and descriptions are dropped and never stored. The reduced list is stored encrypted." },
  { what: "Live calendar address", how: "Only the address is stored, encrypted. The feed is fetched when an operation runs, reduced to timing in memory, and not kept." },
  { what: "Google Calendar sign-in", how: "A refresh token limited to Google's free/busy permission, stored encrypted. Relay asks Google for busy times only." },
  { what: "Documents and notes", how: "The text is stored encrypted, up to 400,000 characters per file. Ranking and profile suggestions need the text itself, so it is not reduced further. At most 24,000 characters are used in one computation." },
  { what: "Bank export (CSV)", how: "Each row is reduced to date, signed amount and a category. The description and merchant text are dropped after categorising. Up to 20,000 rows are stored, encrypted." },
  { what: "Company connectors", how: "The database connection string, or the API base address and one header, stored encrypted. Records are read when an operation runs and are not copied into Relay." },
  { what: "The browser a person used", how: "A random id in a cookie on Relay's own address. Sources are tied to it, and an approval can only use sources connected from the same browser. An app that holds a consent link but not the person's browser sees none of their sources and cannot approve on their behalf. On a new browser the person connects their sources again." },
  { what: "Keys and tokens", how: "API keys, link tokens, agent tokens and receipt links are stored as SHA-256 hashes. Console passwords are stored as scrypt hashes." },
  { what: "Audit log", how: "Every approval, source change, release, refusal and block. A release entry holds the request, the released result and its hash, the bits charged, and how it was computed. Log entries are not encrypted by Relay." },
  { what: "Stored answers", how: "The released result of each question, so the same question returns the same answer." },
  { what: "The person's ID", how: "The ID your app uses for the person, exactly as you send it. Send an opaque ID, not an email address." },
];

const NOT_BUILT: { item: string; today: string }[] = [
  { item: "Attested servers", today: "Planned. Until Relay runs on servers that can prove which code they run, Relay itself can technically read tokens and data." },
  { item: "Reproducible container builds", today: "Not built. You cannot yet rebuild the deployed image and compare it bit for bit." },
  { item: "Outside security review", today: "Not done. This deployment is a first version without an outside security review." },
  { item: "Email receipts", today: "Not built. A person reaches their receipts through the private link shown after approval." },
  { item: "OAuth sign-in for MCP", today: "Not built. Agents use a bearer token bound to one grant." },
  { item: "Published log heads", today: "Not built. The log lives in Relay's own database and its latest hash is not yet published anywhere else." },
];

const TOC: [string, string][] = [
  ["pipeline", "The boundary"],
  ["stored", "Storage"],
  ["bounded", "Bounded disclosure"],
  ["log", "Audit log"],
  ["redteam", "Attack tests"],
  ["fingerprint", "Source fingerprint"],
  ["limits", "Limits"],
  ["report", "Security reports"],
];

export default async function TrustPage() {
  const [redteam, fingerprint] = await Promise.all([readPublicJson("redteam.json").then(asRedteam), readPublicJson("fingerprint.json").then(asFingerprint)]);
  const allPassed = redteam ? redteam.total > 0 && redteam.passed === redteam.total : false;

  return (
    <Site active="/trust">
      <header className="page-head">
        <h1>How trust is meant to work, and where it stands today</h1>
        <p className="lede">
          Relay puts one small, fixed pipeline between personal data and every app and agent that asks for it. This page shows the pipeline, what is stored, how disclosure is
          bounded, and what is still missing.
        </p>
        <div className="notice">
          <Icon name="alert" />
          <p>
            <b>Where it stands.</b> The code is open and the limits below are enforced in code. This deployment is a first version without an outside security review, and Relay itself
            can technically read tokens and data until it runs on attested servers. Attested servers are planned, not built.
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
          <section className="flow" aria-labelledby="pipeline">
            <h2 id="pipeline">Every request goes through six steps, in this order</h2>
            <p className="lede">Requests from the REST API and from agents over MCP use the same code path.</p>
            <ol className="ruled split numbered">
              {PIPELINE.map((s) => (
                <li key={s.name}>
                  <h3>{s.name}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
            <p className="small muted">
              Between steps 1 and 2 Relay looks for a stored answer to the same question. If there is one, it is returned and nothing else runs. The budget is charged before the data
              is read, so a request that fails during fetch or compute still counts.
            </p>
          </section>

          <section className="flow" aria-labelledby="stored">
            <h2 id="stored">What is stored and what is not</h2>
            <div className="table-wrap">
              <table>
                <thead><tr><th>What</th><th>How it is kept</th></tr></thead>
                <tbody>
                  {STORED.map((r) => (<tr key={r.what}><td><b>{r.what}</b></td><td>{r.how}</td></tr>))}
                </tbody>
              </table>
            </div>
            <div className="panels c2">
              <div className="stack s">
                <h3>Encryption</h3>
                <p>Each source is encrypted with AES-256-GCM under its own data key. The data key is wrapped by a master key from the server's environment, and each record is bound to its owner.</p>
                <p>The master key sits on the server. Whoever operates Relay can decrypt what is stored. This is the limit that attested servers are meant to remove.</p>
              </div>
              <div className="stack s">
                <h3>AI model calls</h3>
                <p>Ranking and profile suggestions call the configured model provider. The person's document text and the registered options are sent in that call. The model gets no tools.</p>
                <p>Without a model key these operations run on rules, and nothing is sent to a model provider.</p>
              </div>
            </div>
            <p className="small muted">User data is never sold and never used for training by Relay.</p>
          </section>

          <section className="flow" aria-labelledby="bounded">
            <h2 id="bounded">Five things limit what an app can learn</h2>
            <ol className="ruled split numbered">
              <li>
                <h3>A fixed shape</h3>
                <p>Each operation has one output schema. A result is up to three time slots, a few option IDs, a yes/no with a reason code, a range, or ticked facts. There is no free text field for data to leave through.</p>
              </li>
              <li>
                <h3>Shaped questions</h3>
                <p>Inputs are short lists of allowed values: a window of 3, 7 or 14 days, a registered ID, a parameter that must match a registered pattern. An app cannot write its own query.</p>
              </li>
              <li>
                <h3>Same question, same answer</h3>
                <p>Similar requests are brought to one canonical form. Inside one time window the same question returns the stored answer, so asking again reveals nothing new.</p>
              </li>
              <li>
                <h3>A budget</h3>
                <p>Each answer is charged in bits to a 30-day budget, per person, per app and per operation (per policy grant in company mode). When the budget or the call count is used up, new questions are refused until the period ends.</p>
              </li>
              <li>
                <h3>Definitions pinned by hash</h3>
                <p>Option lists, totals, profile forms and checks are hashed when the grant is created. If the app changes a definition afterwards, requests under the old grant are refused until there is a new approval.</p>
              </li>
            </ol>
            <p><b>The numbers.</b> <Link href="/contracts">See the contracts</Link>. Each contract states its bits per answer, its 30-day budget and its time window.</p>
            <div className="notice">
              <Icon name="info" />
              <p>
                <b>What the budget does not do.</b> It follows the person for one app, so approving the same app again does not reset it. It does not span apps. Two apps that pool their results
                can learn more than either alone. In company mode the budget belongs to the policy grant, so it limits the agent as a whole, across all records.
              </p>
            </div>
          </section>

          <section className="flow" aria-labelledby="log">
            <h2 id="log">A sealed log per person, and a receipt for every result</h2>
            <div className="panels c2">
              <div className="stack s">
                <h3>The log</h3>
                <p>Each person has their own chain of entries. Company-mode apps have one chain per app. Every entry is sealed together with the entry before it, using a key that is not in the database. The newest position is kept in a separately sealed record. An edited, removed, reordered or re-sealed entry breaks the chain, and so does cutting entries off the end.</p>
                <p>Approvals, declined requests, source changes, releases, refused requests on a grant, blocked results, revocations and issued agent tokens are recorded.</p>
              </div>
              <div className="stack s">
                <h3>Receipts</h3>
                <p>Every result comes with a receipt ID. The app's server can fetch the receipt: operation, contract version and hash, hash of the output, bits charged, and its position in the chain.</p>
                <p>In personal mode the person gets a private receipts page. It lists every operation with what was released, re-checks the chain each time it loads, and has buttons to revoke access and remove sources.</p>
              </div>
            </div>
            <p className="small muted">
              Limit: the log is stored in Relay's own database. Someone who can write to the database and saved an earlier copy could put the whole log and its head back to that earlier state, and this would not show until the latest seal is published somewhere outside Relay. Someone who also holds the key can re-seal anything. The
              receipts page is private to whoever has its link.
            </p>
          </section>

          <section className="flow" aria-labelledby="redteam">
            <h2 id="redteam">The attack-test gate</h2>
            <p className="lede">
              The repository holds a set of attack tests. Each one tries to get something past the boundary and passes only if nothing outside the contract comes out. They run with{" "}
              <code>npm run redteam</code>, and a version is meant to ship only when all of them pass.
            </p>
            {redteam ? (
              <>
                <div className={`notice ${allPassed ? "ok" : "bad"}`}>
                  <Icon name={allPassed ? "check" : "x"} />
                  <p>
                    <b>{redteam.passed} of {redteam.total} attack tests passed.</b>{redteam.generated_at ? <> Results generated {when(redteam.generated_at)}.</> : null}
                  </p>
                </div>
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
                <p className="small muted">Passing tests show that these specific attacks failed. They do not show that no attack can succeed.</p>
              </>
            ) : (
              <div className="notice"><Icon name="info" /><p>Attack-test results are not published for this deployment yet.</p></div>
            )}
          </section>

          <section className="flow" aria-labelledby="fingerprint">
            <h2 id="fingerprint">Which code was published</h2>
            {fingerprint ? (
              <dl className="kv">
                <dt>Fingerprint</dt><dd><span className="measured instrument">{fingerprint.fingerprint}</span></dd>
                {fingerprint.files > 0 && (<><dt>Files hashed</dt><dd>{fingerprint.files.toLocaleString("en-GB")}</dd></>)}
                {fingerprint.generated_at && (<><dt>Generated</dt><dd>{when(fingerprint.generated_at)}</dd></>)}
              </dl>
            ) : (
              <div className="notice"><Icon name="info" /><p>No source fingerprint is published for this deployment yet.</p></div>
            )}
            <p>
              The fingerprint is a hash of the source tree. Anyone can recompute it from the repository with <code>node scripts/fingerprint.mjs</code> and compare. It does not prove
              what the server runs.
            </p>
          </section>

          <section className="flow" aria-labelledby="limits">
            <h2 id="limits">What Relay does not protect against, and what is not built yet</h2>
            <div className="panels c2">
              <div className="stack s deep">
                <h3>Limits that stay</h3>
                <ul className="marks">
                  <li><Icon name="x" className="s bad" /><span>Every answer reveals a little. The budget limits how much; it does not make it zero.</span></li>
                  <li><Icon name="x" className="s bad" /><span>Hidden instructions in a person's data can still nudge a ranking inside the allowed outputs.</span></li>
                  <li><Icon name="x" className="s bad" /><span>Two apps that pool their results can learn more than either alone.</span></li>
                  <li><Icon name="x" className="s bad" /><span>Relay limits what leaves it. It does not control what an app does with a result afterwards.</span></li>
                  <li><Icon name="x" className="s bad" /><span>Using Relay does not take you out of data protection law, and your responsibility does not move to Relay.</span></li>
                </ul>
              </div>
              <div className="stack s">
                <h3>Limits of this version</h3>
                <ul className="marks">
                  <li><Icon name="lock" className="s" /><span>Relay itself can technically read tokens and data until it runs on attested servers.</span></li>
                  <li><Icon name="lock" className="s" /><span>Uploaded files are stored encrypted after being reduced to what operations need. Live sources store only an encrypted address or token.</span></li>
                  <li><Icon name="lock" className="s" /><span>AI operations call the configured model provider. Without a key they run on rules.</span></li>
                  <li><Icon name="lock" className="s" /><span>No outside security review has been done.</span></li>
                </ul>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Not built yet</th><th>What applies today</th></tr></thead>
                <tbody>
                  {NOT_BUILT.map((r) => (<tr key={r.item}><td><b>{r.item}</b></td><td>{r.today}</td></tr>))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="flow" aria-labelledby="report">
            <h2 id="report">How to report a vulnerability</h2>
            <p>
              Write to the maintainers privately, at the address in <code>SECURITY.md</code> of the repository. Do not open a public issue for a security problem. Say what you found,
              how to reproduce it, and what an attacker could gain. Please do not test against other people's data.
            </p>
            <p className="small muted">In scope: anything that gets data past the boundary, bypasses a grant or a budget, or breaks the log. <Link href="/docs">Developer documentation</Link></p>
          </section>
        </div>
      </div>
    </Site>
  );
}
