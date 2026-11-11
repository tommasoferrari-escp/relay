import type { Metadata } from "next";
import { receiptState } from "@/lib/connect";
import { RelayError } from "@/lib/errors";
import { Icon, Mark } from "../../components/Icon";
import { ReceiptActions } from "./ReceiptActions";
import "./receipts.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your receipts", robots: { index: false } };

const when = (ms: number) => new Date(ms).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

/** What crossed the boundary, as separate values. Relay wrote these, so they are set in the instrument face. */
function released(op: string | null, out: any): React.ReactNode[] {
  if (op === "find_slots") return (out?.slots ?? []).length ? (out.slots as { start: string }[]).map((s) => when(Date.parse(s.start))) : ["no free slots"];
  if (op === "rank_options") return [`order: ${(out?.ranking ?? []).join(", ")}`];
  if (op === "aggregate") return [out?.bucket === -1 ? "too few to show" : out?.from === null ? `under ${out?.to}` : out?.to === null ? `${out?.from} or more` : `between ${out?.from} and ${out?.to}`];
  if (op === "profile") { const facts = Object.entries(out?.facts ?? {}).map(([k, v]) => `${k}: ${v}`); return facts.length ? facts : ["no facts"]; }
  return [JSON.stringify(out)];
}

type Entry = { type: string; title: string | null; operation: string | null; detail: any };

function describe(e: Entry, app: string) {
  switch (e.type) {
    case "operation.released": return (
      <>
        <p><b>{e.title}</b></p>
        <ul className="receipt-out measured instrument">{released(e.operation, e.detail.output).map((v, i) => <li key={i}>{v}</li>)}</ul>
        <p className="receipt-meta small muted">
          <span>Contract <span className="measured instrument">{e.detail.contract?.operation} v{e.detail.contract?.version} ({e.detail.contract?.hash})</span></span>
          <span>by {e.detail.engine === "ai" ? "AI inside Relay" : e.detail.engine === "person_review" ? "your review" : "fixed rules"}</span>
          <span className="measured instrument">{e.detail.bits} bits</span>
        </p>
      </>
    );
    case "operation.refused": return <p><b>{e.title}</b> <span className="muted">{String(e.detail.code).replace(/_/g, " ")}. Nothing released.</span></p>;
    case "operation.blocked": return <p><b>{e.title}</b> <span className="muted">Broke the contract. Nothing left Relay.</span></p>;
    case "grant.approved": return <p><b>You approved {app}</b> for {e.detail.days} days.</p>;
    case "grant.declined": return <p><b>You declined {app}.</b></p>;
    case "grant.revoked": return <p><b>Access revoked</b> {e.detail.by === "person" ? "by you" : `by ${app}`}.</p>;
    case "grant.agent_token_issued": return <p><b>AI agent token issued</b> within what you approved.</p>;
    case "source.connected": return <p><b>Source connected:</b> {e.detail.label}.</p>;
    case "source.removed": return <p><b>Source removed.</b></p>;
    default: return <p>{e.type}</p>;
  }
}

/** Status of an entry: green when a result was released, red when a request was refused or blocked, amber for the person's own acts. */
function status(type: string) {
  if (type === "operation.released") return <span className="chip ok"><Icon name="check" className="s" />released</span>;
  if (type === "operation.refused") return <span className="chip bad"><Icon name="x" className="s" />refused</span>;
  if (type === "operation.blocked") return <span className="chip bad"><Icon name="x" className="s" />blocked</span>;
  if (type === "grant.approved" || type === "grant.declined" || type === "source.connected" || type === "source.removed") return <span className="chip person"><Icon name="person" className="s" />you</span>;
  return null;
}

const Brand = () => <header className="receipts-brand"><Mark /><span>Relay</span><span className="label">your receipts</span></header>;

export default async function ReceiptsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let s: Awaited<ReturnType<typeof receiptState>>;
  try { s = await receiptState(token); } catch (e) {
    return (
      <main className="paper receipts">
        <div className="shell narrow receipts-page">
          <Brand />
          <div className="page-head"><h1>Not found</h1><p className="lede">{e instanceof RelayError ? e.message : "This link is not valid."}</p></div>
        </div>
      </main>
    );
  }
  const app = s.app.name;
  const ran = s.events.filter((e) => e.type === "operation.released");
  const stopped = s.events.filter((e) => e.type === "operation.refused" || e.type === "operation.blocked").length;
  const bits = +ran.reduce((sum, e) => sum + (Number(e.detail?.bits) || 0), 0).toFixed(2);
  return (
    <main className="paper receipts">
      <div className="shell narrow receipts-page">
        <Brand />
        <div className="page-head">
          <h1>What {app} got</h1>
          <p className="lede">Only these answers left Relay, never your records.</p>
        </div>

        <dl className="receipts-sum" aria-label="Totals for the activity listed below">
          <div><dt className="label">Answers</dt><dd className="reading">{ran.length}</dd></div>
          <div><dt className="label">Stopped</dt><dd className="reading">{stopped}</dd></div>
          <div><dt className="label">Limit used</dt><dd className="reading instrument">{bits}<small>bits</small></dd></div>
        </dl>

        <section className="receipts-sec" aria-labelledby="r-access">
          <h2 id="r-access">Access</h2>
          {s.grants.length === 0 && <p className="muted">Nothing approved yet.</p>}
          {s.grants.length > 0 && (
            <ul className="ruled">
              {s.grants.map((g) => (
                <li className="receipts-item" key={g.id}>
                  <div className="stack s">
                    <p><b>{g.operations.join(", ")}</b> <span className={g.status === "active" ? "chip ok" : "chip"}>{g.status}</span></p>
                    <p className="receipt-meta small muted"><span>Approved {when(g.created_at)}</span>{g.status === "active" && <span>ends {when(g.expires_at)}</span>}</p>
                  </div>
                  {g.status === "active" && <ReceiptActions token={token} action="revoke" id={g.id} label="Revoke" />}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="receipts-sec" aria-labelledby="r-sources">
          <h2 id="r-sources">Sources</h2>
          {s.sources.length === 0 && <p className="muted">None connected.</p>}
          {s.sources.length > 0 && (
            <ul className="ruled">
              {s.sources.map((c) => (
                <li className="receipts-item" key={c.id}>
                  <div className="stack s"><p><b>{c.label}</b></p><p className="small muted">Added {when(Date.parse(c.added_at))}</p></div>
                  <ReceiptActions token={token} action="disconnect" id={c.id} label="Remove" />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="receipts-sec" aria-labelledby="r-activity">
          <h2 id="r-activity">Activity</h2>
          <p className={`notice ${s.log.ok ? "ok" : "bad"}`}><Icon name={s.log.ok ? "lock" : "alert"} /><span>{s.log.ok ? <>Log intact: {s.log.length} sealed entries. Latest seal <code>{(s.log.head ?? "").slice(0, 16)}</code>.</> : <>Integrity check failed at entry {s.log.broken_at}. Treat this log as tampered with.</>}</span></p>
          <ol className="ruled receipts-log">
            {s.events.map((e) => (
              <li key={e.id}>
                <time className="small muted nowrap" dateTime={new Date(e.ts).toISOString()}>{when(e.ts)}</time>
                <div className="stack s">{describe(e, app)}</div>
                <div className="receipts-status">{status(e.type)}</div>
              </li>
            ))}
          </ol>
        </section>

        <p className="receipts-foot"><span>Secured by Relay</span><span>open source</span><span>never sold, never used for training</span><span>keep this link private</span></p>
      </div>
    </main>
  );
}
