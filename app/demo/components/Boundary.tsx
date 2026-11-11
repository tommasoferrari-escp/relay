import Link from "next/link";
import { Icon } from "@/app/components/Icon";
import type { ContractInfo, Run } from "../lib/types";

export type BoundaryRun = { label?: string; run: Run };

const upper = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const cacheNote = "Same answer as earlier, served from cache. No budget used.";

/**
 * Relay's own record of a result, shown on graphite under the made-up app: the exact JSON that left Relay, and what did not.
 * `ask` is the question in plain words. `children` adds to the "stayed inside" side (the support demo shows the full order record there).
 */
export function Boundary({ receiver, inside = "Relay", runs, contract, ask, children }: { receiver: string; inside?: string; runs: BoundaryRun[]; contract: ContractInfo; ask?: string; children?: React.ReactNode }) {
  if (!runs.length) return null;
  const last = runs[runs.length - 1].run;
  const many = runs.length > 1;
  const resets = new Date(last.budget.resets_at);
  return (
    <section className="section tight demo-record" aria-label="What crossed the boundary">
      <div className="section-head">
        <h2 className="d-two">What crossed. <span>And everything that stayed behind.</span></h2>
      </div>
      <div className="record">
        <div className="record-ask">
          <span className="label">{upper(receiver)} asked</span>
          <p>{ask ?? contract.title}</p>
        </div>
        <div className="record-sides">
          <div>
            <h3 className="label">Exactly what {receiver} received</h3>
            {many ? (
              <div className="record-runs">
                {runs.map(({ label, run }, i) => (
                  <div key={`${run.receipt_id}-${i}`}>
                    {label ? <span className="small"><b>{label}</b></span> : null}
                    <pre>{JSON.stringify(run.result)}</pre>
                    <span className="small muted">
                      Receipt <span className="measured instrument">{run.receipt_id}</span>. {run.cached ? cacheNote : "Fresh answer."}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <pre>{JSON.stringify(last.result, null, 2)}</pre>
            )}
          </div>
          <div className="stayed">
            <h3 className="label">What stayed inside {inside}</h3>
            {children}
            <p className="small muted">This question can never give out:</p>
            <ul className="marks small">
              {contract.never_released.map((item) => (
                <li key={item}><Icon name="x" className="s bad" />{item}</li>
              ))}
            </ul>
          </div>
        </div>
        <div className="record-foot">
          {many ? null : (
            <>
              <div>
                <span className="label">Receipt</span>
                <span className="measured instrument">{last.receipt_id}</span>
              </div>
              <div>
                <span className="label">Answer</span>
                <span className="measured instrument">{last.cached ? "From cache" : "Fresh"}</span>
                <span className="small muted">{last.cached ? cacheNote : "Fresh answer."}</span>
              </div>
            </>
          )}
          <div>
            <span className="label">Limit left this month</span>
            <span className="measured instrument">{last.budget.bits_left} of {contract.bits_per_30_days} bits, {last.budget.calls_left} of {contract.calls_per_30_days} answers</span>
            <span className="small muted">
              How much more this app may learn{Number.isNaN(resets.getTime()) ? "." : `. It resets on ${resets.toLocaleDateString(undefined, { day: "numeric", month: "long" })}.`}
            </span>
          </div>
          <div>
            <span className="label">Rules</span>
            <span className="measured instrument">version {last.contract.version}, fingerprint {last.contract.hash}</span>
            <span className="small muted"><Link href="/contracts">See the public rules this answer was checked against</Link> (<code>{contract.operation}</code>, {contract.title}).</span>
          </div>
        </div>
      </div>
    </section>
  );
}
