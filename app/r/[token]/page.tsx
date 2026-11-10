import type { Metadata } from "next";
import { receiptState } from "@/lib/connect";
import { RelayError } from "@/lib/errors";
import { ReceiptActions } from "./ReceiptActions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your receipts", robots: { index: false } };

const when = (ms: number) => new Date(ms).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" });

function Released({ op, out }: { op: string | null; out: any }) {
  if (op === "find_slots") return <>{(out?.slots ?? []).length ? (out.slots as { start: string }[]).map((s) => when(Date.parse(s.start))).join(" · ") : "no free slots"}</>;
  if (op === "rank_options") return <>option IDs in order: {(out?.ranking ?? []).join(", ")}</>;
  if (op === "aggregate") return <>{out?.bucket === -1 ? "too few to show" : out?.from === null ? `under ${out?.to}` : out?.to === null ? `${out?.from} or more` : `between ${out?.from} and ${out?.to}`}</>;
  if (op === "profile") return <>{Object.entries(out?.facts ?? {}).map(([k, v]) => `${k}: ${v}`).join(" · ") || "no facts"}</>;
  return <code>{JSON.stringify(out)}</code>;
}

function describe(e: { type: string; title: string | null; operation: string | null; detail: any }, app: string) {
  switch (e.type) {
    case "operation.released": return <><b>{app} ran “{e.title}”.</b> Released: <Released op={e.operation} out={e.detail.output} /><br /><span className="sm muted">Contract {e.detail.contract?.operation} v{e.detail.contract?.version} ({e.detail.contract?.hash}) · computed by {e.detail.engine === "ai" ? "an AI model inside Relay" : e.detail.engine === "person_review" ? "your own review" : "fixed rules"} · counted {e.detail.bits} bits against the budget</span></>;
    case "operation.refused": return <><b>A request for “{e.title}” was refused.</b> <span className="muted">Reason: {String(e.detail.code).replace(/_/g, " ")}. Nothing was released.</span></>;
    case "operation.blocked": return <><b>A result for “{e.title}” was blocked at release.</b> <span className="muted">It did not match the contract, so nothing left Relay.</span></>;
    case "grant.approved": return <><b>You approved {app}</b> for {e.detail.days} days.</>;
    case "grant.declined": return <><b>You declined a request from {app}.</b></>;
    case "grant.revoked": return <><b>Access was revoked</b> {e.detail.by === "person" ? "by you" : `by ${app}`}.</>;
    case "grant.agent_token_issued": return <><b>{app} issued a token for an AI agent</b> limited to what you approved.</>;
    case "source.connected": return <><b>You connected a source:</b> {e.detail.label}.</>;
    case "source.removed": return <><b>A source was removed.</b></>;
    default: return <>{e.type}</>;
  }
}

export default async function ReceiptsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let s: Awaited<ReturnType<typeof receiptState>>;
  try { s = await receiptState(token); } catch (e) {
    return <main className="wrap narrow"><h1>Not found</h1><p className="lede">{e instanceof RelayError ? e.message : "This link is not valid."}</p></main>;
  }
  const app = s.app.name;
  return (
    <main className="wrap narrow">
      <p className="eyebrow">Relay · your receipts</p>
      <h1>What {app} ran on your data</h1>
      <p className="lede">Every operation is listed here with exactly what was released. {app} never received your records. This page is private to whoever has its link.</p>

      <section>
        <h2>Access</h2>
        {s.grants.length === 0 && <p className="muted">Nothing approved yet.</p>}
        {s.grants.map((g) => (
          <div className="card" key={g.id} style={{ marginBottom: 8 }}>
            <div className="row between">
              <div><b>{g.operations.join(", ")}</b> <span className={`pill ${g.status === "active" ? "p-g" : "p-n"}`}>{g.status}</span><br /><span className="sm muted">Approved {when(g.created_at)} · {g.status === "active" ? `ends ${when(g.expires_at)}` : "no longer active"}</span></div>
              {g.status === "active" && <ReceiptActions token={token} action="revoke" id={g.id} label="Revoke" />}
            </div>
          </div>
        ))}
      </section>

      <section>
        <h2>Connected sources</h2>
        {s.sources.length === 0 && <p className="muted">No sources connected.</p>}
        {s.sources.map((c) => (
          <div className="card" key={c.id} style={{ marginBottom: 8 }}><div className="row between"><div><b>{c.label}</b><br /><span className="sm muted">Added {when(Date.parse(c.added_at))}</span></div><ReceiptActions token={token} action="disconnect" id={c.id} label="Remove" /></div></div>
        ))}
      </section>

      <section>
        <h2>Activity</h2>
        <p className={`note ${s.log.ok ? "g" : "r"}`}>{s.log.ok ? <>This log is intact: {s.log.length} entries, each one sealed to the one before it. Latest seal <code>{(s.log.head ?? "").slice(0, 16)}</code>.</> : <>This log failed its integrity check at entry {s.log.broken_at}. Treat it as tampered with.</>}</p>
        <div className="tw"><table><tbody>
          {s.events.map((e) => (<tr key={e.id}><td className="sm muted" style={{ whiteSpace: "nowrap" }}>{when(e.ts)}</td><td>{describe(e, app)}</td></tr>))}
        </tbody></table></div>
      </section>
      <p className="sm muted center" style={{ marginTop: 28 }}>Secured by Relay · open source · your data is never sold and never used for training</p>
    </main>
  );
}
